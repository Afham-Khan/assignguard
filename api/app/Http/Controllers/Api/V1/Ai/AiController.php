<?php

namespace App\Http\Controllers\Api\V1\Ai;

use App\Http\Controllers\Controller;
use App\Http\Requests\Ai\FeedbackDraftRequest;
use App\Http\Requests\Ai\SuggestRubricRequest;
use App\Models\Assignment;
use App\Models\Submission;
use App\Services\Ai\FeedbackDraftService;
use App\Services\Ai\RubricSuggester;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

/** AI helpers. Nothing is saved: the teacher edits the result and saves it through grading/rubric endpoints. */
class AiController extends Controller
{
    public function feedbackDraft(FeedbackDraftRequest $request, Submission $submission, FeedbackDraftService $drafts): JsonResponse
    {
        $result = $drafts->draft(
            $submission,
            $request->has('scores') ? $request->validated('scores') : null,
            $request->filled('raw_score') ? (float) $request->validated('raw_score') : null,
        );

        return ApiResponse::ok($result, $result['source'] === 'gemini'
            ? 'Draft ready. Review and edit it before saving.'
            : 'Draft created from the rubric template. Review and edit it before saving.');
    }

    public function suggestRubric(SuggestRubricRequest $request, Assignment $assignment, RubricSuggester $suggester): JsonResponse
    {
        $result = $suggester->suggest($assignment, (int) ($request->validated('criteria_count') ?? 4));

        return ApiResponse::ok($result, 'Suggested criteria. Nothing is saved until you save the rubric.');
    }
}
