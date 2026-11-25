<?php

namespace App\Http\Controllers\Api\V1\Similarity;

use App\Enums\MatchReview;
use App\Http\Controllers\Controller;
use App\Http\Requests\Similarity\ListMatchesRequest;
use App\Http\Requests\Similarity\ReviewMatchRequest;
use App\Http\Resources\SimilarityMatchResource;
use App\Jobs\RecheckAssignment;
use App\Models\Assignment;
use App\Models\SimilarityMatch;
use App\Models\Submission;
use App\Services\AuditLogger;
use App\Services\Similarity\SimilarityOverview;
use App\Services\Similarity\SimilarityService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SimilarityController extends Controller
{
    /** Summary + distribution in meta, matched pairs (highest first) as the paginated data. */
    public function index(ListMatchesRequest $request, Assignment $assignment, SimilarityOverview $overview): JsonResponse
    {
        $pairs = $overview->pairs($assignment, $request->validated(), $this->perPage($request));

        return ApiResponse::paginated($pairs, SimilarityMatchResource::class, extraMeta: $overview->summary($assignment));
    }

    public function show(Request $request, SimilarityMatch $match, SimilarityOverview $overview): JsonResponse
    {
        $this->authorize('view', $match);

        $detail = $overview->detail($match);

        return ApiResponse::ok([
            ...(new SimilarityMatchResource($match))->resolve($request),
            ...$detail,
        ]);
    }

    public function review(ReviewMatchRequest $request, SimilarityMatch $match, SimilarityService $similarity, SimilarityOverview $overview): JsonResponse
    {
        $status = MatchReview::from($request->validated('status'));
        $match = $similarity->review($match, $status, $request->validated('note'), $request->user());

        $submissions = Submission::query()
            ->whereIn('id', array_filter([$match->submission_a_id, $match->submission_b_id]))
            ->get(['id', 'similarity_score', 'flagged'])
            ->map(fn (Submission $s) => ['id' => $s->id, 'similarity_score' => (float) $s->similarity_score, 'flagged' => $s->flagged]);

        return ApiResponse::ok([
            ...(new SimilarityMatchResource($match->load('reviewer:id,name')))->resolve($request),
            'submissions' => $submissions,
            'history' => $overview->history($match),
        ], match ($status) {
            MatchReview::Confirmed => 'Match confirmed.',
            MatchReview::Dismissed => 'Match dismissed.',
            MatchReview::Pending => 'Match moved back to pending.',
        });
    }

    public function recheck(Request $request, Assignment $assignment, AuditLogger $audit): JsonResponse
    {
        $this->authorize('manage', $assignment);

        RecheckAssignment::dispatch($assignment);
        $audit->log('similarity.recheck_requested', $assignment);

        return ApiResponse::ok(['assignment_id' => $assignment->id, 'queued' => true],
            'Re-check queued. Scores update in a minute or two.', 202);
    }
}
