<?php

namespace App\Http\Controllers\Api\V1\Courses;

use App\Http\Controllers\Controller;
use App\Http\Requests\Courses\StoreReferenceRequest;
use App\Http\Resources\ReferenceDocumentResource;
use App\Models\Course;
use App\Models\ReferenceDocument;
use App\Services\ReferenceDocumentService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class ReferenceDocumentController extends Controller
{
    public function __construct(private readonly ReferenceDocumentService $references) {}

    public function index(Course $course): JsonResponse
    {
        $this->authorize('viewAny', [ReferenceDocument::class, $course]);

        return ApiResponse::ok(ReferenceDocumentResource::collection($this->references->list($course)));
    }

    public function store(StoreReferenceRequest $request, Course $course): JsonResponse
    {
        $reference = $this->references->upload($course, $request->file('file'), $request->validated(), $request->user());

        return ApiResponse::created(
            new ReferenceDocumentResource($reference),
            'Reference uploaded. It will be checked against submissions once processed.',
        );
    }

    public function destroy(ReferenceDocument $reference): JsonResponse
    {
        $this->authorize('delete', $reference);

        $this->references->delete($reference);

        return ApiResponse::message('Reference removed.');
    }
}
