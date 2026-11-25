<?php

namespace App\Http\Controllers\Api\V1\Assignments;

use App\Http\Controllers\Controller;
use App\Http\Requests\Assignments\UpdateRubricRequest;
use App\Http\Resources\RubricCriterionResource;
use App\Models\Assignment;
use App\Services\RubricService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class RubricController extends Controller
{
    public function update(UpdateRubricRequest $request, Assignment $assignment, RubricService $rubric): JsonResponse
    {
        $assignment = $rubric->replace($assignment, $request->validated('criteria'));

        return ApiResponse::ok([
            'max_points' => (float) $assignment->max_points,
            'criteria' => RubricCriterionResource::collection($assignment->rubric)->resolve($request),
        ], 'Rubric saved.');
    }
}
