<?php

namespace App\Http\Controllers\Api\V1\Me;

use App\Http\Controllers\Controller;
use App\Http\Requests\Me\ListMySubmissionsRequest;
use App\Http\Resources\MySubmissionRowResource;
use App\Services\StudentWorkService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Student: own submissions and grades across every enrolled course, so the SPA needs one request each. */
class StudentWorkController extends Controller
{
    public function __construct(private readonly StudentWorkService $work) {}

    public function submissions(ListMySubmissionsRequest $request): JsonResponse
    {
        $page = $this->work->submissions($request->user(), $request->validated(), $this->perPage($request));

        return ApiResponse::paginated($page, MySubmissionRowResource::class);
    }

    public function grades(Request $request): JsonResponse
    {
        return ApiResponse::ok($this->work->grades($request->user()));
    }
}
