<?php

namespace App\Http\Controllers\Api\V1\Courses;

use App\Http\Controllers\Controller;
use App\Http\Requests\Courses\ListCoursesRequest;
use App\Http\Requests\Courses\StoreCourseRequest;
use App\Http\Requests\Courses\UpdateCourseRequest;
use App\Http\Resources\CourseResource;
use App\Models\Course;
use App\Services\CourseService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CourseController extends Controller
{
    public function __construct(private readonly CourseService $courses) {}

    public function index(ListCoursesRequest $request): JsonResponse
    {
        $courses = $this->courses->paginate($request->user(), $request->validated(), $this->perPage($request));

        return ApiResponse::paginated($courses, CourseResource::class);
    }

    /** Distinct terms of the courses the caller can see (newest first), for filter options. */
    public function terms(Request $request): JsonResponse
    {
        return ApiResponse::ok($this->courses->terms($request->user()));
    }

    public function store(StoreCourseRequest $request): JsonResponse
    {
        $course = $this->courses->create($request->user(), $request->validated());

        return ApiResponse::created(new CourseResource($course), 'Course created.');
    }

    public function show(Request $request, Course $course): JsonResponse
    {
        $this->authorize('view', $course);

        return ApiResponse::ok(new CourseResource($this->courses->detail($course, $request->user())));
    }

    public function update(UpdateCourseRequest $request, Course $course): JsonResponse
    {
        $course = $this->courses->update($course, $request->validated(), $request->user());

        return ApiResponse::ok(new CourseResource($course), 'Course updated.');
    }

    public function archive(Request $request, Course $course): JsonResponse
    {
        $this->authorize('archive', $course);

        return ApiResponse::ok(new CourseResource($this->courses->archive($course, $request->user())), 'Course archived.');
    }

    public function unarchive(Request $request, Course $course): JsonResponse
    {
        $this->authorize('archive', $course);

        return ApiResponse::ok(new CourseResource($this->courses->unarchive($course, $request->user())), 'Course restored.');
    }

    public function regenerateJoinCode(Request $request, Course $course): JsonResponse
    {
        $this->authorize('manage', $course);

        return ApiResponse::ok(
            new CourseResource($this->courses->regenerateJoinCode($course, $request->user())),
            'New join code generated. The old code no longer works.',
        );
    }

    public function toggleJoin(Request $request, Course $course): JsonResponse
    {
        $this->authorize('manage', $course);

        $course = $this->courses->toggleJoin($course, $request->user());

        return ApiResponse::ok(
            new CourseResource($course),
            $course->join_enabled ? 'Students can now join with the code.' : 'Joining by code is turned off.',
        );
    }
}
