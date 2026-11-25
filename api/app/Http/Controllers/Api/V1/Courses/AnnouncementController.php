<?php

namespace App\Http\Controllers\Api\V1\Courses;

use App\Http\Controllers\Controller;
use App\Http\Requests\Courses\StoreAnnouncementRequest;
use App\Http\Requests\Courses\UpdateAnnouncementRequest;
use App\Http\Resources\AnnouncementResource;
use App\Models\Announcement;
use App\Models\Course;
use App\Services\AnnouncementService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AnnouncementController extends Controller
{
    public function __construct(private readonly AnnouncementService $announcements) {}

    public function index(Request $request, Course $course): JsonResponse
    {
        $this->authorize('viewAny', [Announcement::class, $course]);

        return ApiResponse::paginated(
            $this->announcements->paginate($course, $this->perPage($request, 10)),
            AnnouncementResource::class,
        );
    }

    public function store(StoreAnnouncementRequest $request, Course $course): JsonResponse
    {
        $announcement = $this->announcements->create($course, $request->user(), $request->validated());

        return ApiResponse::created(new AnnouncementResource($announcement), 'Announcement posted. Students have been notified.');
    }

    public function update(UpdateAnnouncementRequest $request, Announcement $announcement): JsonResponse
    {
        $announcement = $this->announcements->update($announcement, $request->validated());

        return ApiResponse::ok(new AnnouncementResource($announcement), 'Announcement updated.');
    }

    public function destroy(Announcement $announcement): JsonResponse
    {
        $this->authorize('delete', $announcement);

        $this->announcements->delete($announcement);

        return ApiResponse::message('Announcement deleted.');
    }
}
