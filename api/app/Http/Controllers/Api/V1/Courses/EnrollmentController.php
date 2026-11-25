<?php

namespace App\Http\Controllers\Api\V1\Courses;

use App\Http\Controllers\Controller;
use App\Http\Requests\Courses\AddStudentsRequest;
use App\Http\Requests\Courses\ImportStudentsRequest;
use App\Http\Requests\Courses\JoinCourseRequest;
use App\Http\Requests\Courses\ListStudentsRequest;
use App\Http\Resources\CourseResource;
use App\Http\Resources\UserResource;
use App\Models\Course;
use App\Models\User;
use App\Services\CourseService;
use App\Services\EnrollmentService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class EnrollmentController extends Controller
{
    public function __construct(private readonly EnrollmentService $enrollment) {}

    public function join(JoinCourseRequest $request, CourseService $courses): JsonResponse
    {
        $course = $this->enrollment->join($request->user(), $request->string('code')->toString());

        return ApiResponse::ok(
            new CourseResource($courses->detail($course, $request->user())),
            "You joined {$course->code} {$course->title}.",
        );
    }

    public function index(ListStudentsRequest $request, Course $course): JsonResponse
    {
        $students = $this->enrollment->students($course, $request->validated(), $this->perPage($request));

        return ApiResponse::paginated($students, UserResource::class);
    }

    public function store(AddStudentsRequest $request, Course $course): JsonResponse
    {
        $result = $this->enrollment->addByEmails($course, $request->validated('emails'));

        return ApiResponse::ok($result, $this->summaryMessage($result['summary']));
    }

    public function import(ImportStudentsRequest $request, Course $course): JsonResponse
    {
        $result = $this->enrollment->import($course, $request->file('file')->getRealPath());

        return ApiResponse::ok($result, $this->summaryMessage($result['summary']));
    }

    public function destroy(Course $course, User $student): JsonResponse
    {
        $this->authorize('manage', $course);

        $this->enrollment->unenrol($course, $student);

        return ApiResponse::message("{$student->name} was removed from the course. Their submissions are kept.");
    }

    /**
     * @param  array{enrolled: int, skipped: int}  $summary
     */
    private function summaryMessage(array $summary): string
    {
        return "{$summary['enrolled']} enrolled, {$summary['skipped']} skipped.";
    }
}
