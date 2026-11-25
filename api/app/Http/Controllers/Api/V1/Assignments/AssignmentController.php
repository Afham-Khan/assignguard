<?php

namespace App\Http\Controllers\Api\V1\Assignments;

use App\Http\Controllers\Controller;
use App\Http\Requests\Assignments\StoreAssignmentRequest;
use App\Http\Requests\Assignments\UpdateAssignmentRequest;
use App\Http\Resources\AssignmentResource;
use App\Models\Assignment;
use App\Models\Course;
use App\Services\AssignmentService;
use App\Services\GradebookService;
use App\Support\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssignmentController extends Controller
{
    public function __construct(private readonly AssignmentService $assignments) {}

    public function index(Request $request, Course $course): JsonResponse
    {
        $this->authorize('view', $course);

        $page = $this->assignments->listForCourse(
            $course,
            $request->user(),
            $request->only(['search', 'status', 'sort', 'direction']),
            $this->perPage($request),
        );

        return ApiResponse::paginated($page, AssignmentResource::class);
    }

    public function store(StoreAssignmentRequest $request, Course $course): JsonResponse
    {
        $assignment = $this->assignments->create($course, $request->user(), $request->validated());

        return ApiResponse::created($this->detail($assignment, $request), 'Assignment created as a draft.');
    }

    public function show(Request $request, Assignment $assignment): JsonResponse
    {
        $this->authorize('view', $assignment);

        return ApiResponse::ok($this->detail($assignment, $request));
    }

    public function update(UpdateAssignmentRequest $request, Assignment $assignment): JsonResponse
    {
        $assignment = $this->assignments->update($assignment, $request->validated());

        return ApiResponse::ok($this->detail($assignment, $request), 'Assignment updated.');
    }

    public function destroy(Assignment $assignment): JsonResponse
    {
        $this->authorize('delete', $assignment);

        $this->assignments->delete($assignment);

        return ApiResponse::message('Assignment deleted.');
    }

    public function publish(Request $request, Assignment $assignment): JsonResponse
    {
        $this->authorize('manage', $assignment);

        $assignment = $this->assignments->publish($assignment);
        $message = $assignment->isVisibleToStudents()
            ? 'Assignment published. Students have been notified.'
            : 'Assignment scheduled. Students will see it at the publish time.';

        return ApiResponse::ok($this->detail($assignment, $request), $message);
    }

    public function close(Request $request, Assignment $assignment): JsonResponse
    {
        $this->authorize('manage', $assignment);

        return ApiResponse::ok($this->detail($this->assignments->close($assignment), $request), 'Assignment closed.');
    }

    public function reopen(Request $request, Assignment $assignment): JsonResponse
    {
        $this->authorize('manage', $assignment);

        return ApiResponse::ok($this->detail($this->assignments->reopen($assignment), $request), 'Assignment reopened.');
    }

    public function duplicate(Request $request, Assignment $assignment): JsonResponse
    {
        $this->authorize('manage', $assignment);

        $copy = $this->assignments->duplicate($assignment, $request->user());

        return ApiResponse::created($this->detail($copy, $request), 'Copy created as a draft. Set its dates before publishing.');
    }

    public function stats(Assignment $assignment, GradebookService $gradebook): JsonResponse
    {
        $this->authorize('viewSubmissions', $assignment);

        return ApiResponse::ok($gradebook->assignmentStats($assignment));
    }

    private function detail(Assignment $assignment, Request $request): AssignmentResource
    {
        $user = $request->user();
        $assignment->load(['course', 'rubric', 'files']);

        if ($user->isStudent()) {
            $assignment->load(['submissions' => fn ($q) => $q->where('student_id', $user->id)]);
        } else {
            $assignment->loadExists([
                'submissions as has_submissions',
                'submissions as has_grades' => fn (Builder $q) => $q->whereNotNull('graded_at'),
            ]);
        }

        return new AssignmentResource($assignment);
    }
}
