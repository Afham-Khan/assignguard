<?php

namespace App\Http\Controllers\Api\V1\Similarity;

use App\Http\Controllers\Controller;
use App\Http\Requests\Similarity\ReviewQueueRequest;
use App\Http\Resources\SimilarityMatchResource;
use App\Services\Similarity\SimilarityOverview;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class ReviewQueueController extends Controller
{
    public function __invoke(ReviewQueueRequest $request, SimilarityOverview $overview): JsonResponse
    {
        $matches = $overview->reviewQueue($request->user(), $request->validated(), $this->perPage($request));

        return ApiResponse::paginated($matches, SimilarityMatchResource::class);
    }
}
