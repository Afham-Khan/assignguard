<?php

namespace App\Http\Controllers\Api\V1\Submissions;

use App\Http\Controllers\Controller;
use App\Http\Requests\Submissions\SubmitRequest;
use App\Http\Resources\RosterRowResource;
use App\Http\Resources\SubmissionResource;
use App\Http\Resources\SubmissionVersionResource;
use App\Models\Assignment;
use App\Models\Submission;
use App\Services\SubmissionService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SubmissionController extends Controller
{
    public function __construct(private readonly SubmissionService $submissions) {}

    /** Teacher/admin: every student on the roster, missing ones included. */
    public function index(Request $request, Assignment $assignment): JsonResponse
    {
        $this->authorize('viewSubmissions', $assignment);

        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['submitted', 'graded', 'returned', 'missing'])],
            'sort' => ['nullable', Rule::in(['name', 'submitted_at', 'similarity', 'score'])],
            'direction' => ['nullable', Rule::in(['asc', 'desc'])],
        ]);

        $page = $this->submissions->roster($assignment, [
            ...$filters,
            'flagged' => $request->boolean('flagged'),
            'late' => $request->boolean('late'),
        ], $this->perPage($request));

        return ApiResponse::paginated($page, RosterRowResource::class);
    }

    /** Student: own submission with versions and receipts; grade only once released. */
    public function mine(Request $request, Assignment $assignment): JsonResponse
    {
        $this->authorize('submit', $assignment);

        $submission = $this->submissions->findFor($assignment, $request->user())
            ?->load(['versions', 'rubricScores'])
            ->setRelation('assignment', $assignment);
        $attemptsUsed = $submission?->attempts ?? 0;
        $blocker = $this->submissions->blockerFor($assignment, $submission);

        return ApiResponse::ok([
            'submission' => $submission ? (new SubmissionResource($submission))->resolve($request) : null,
            'attempts_used' => $attemptsUsed,
            'attempts_left' => max(0, $assignment->max_attempts - $attemptsUsed),
            'can_submit' => $blocker === null,
            'blocked_reason' => $blocker,
        ]);
    }

    public function store(SubmitRequest $request, Assignment $assignment): JsonResponse
    {
        $version = $this->submissions->submit(
            $assignment,
            $request->user(),
            $request->file('file'),
            $request->validated('note'),
            $request->ip(),
        );

        return ApiResponse::created([
            'submission' => (new SubmissionResource($version->submission->unsetRelation('assignment')))->resolve($request),
            'version' => (new SubmissionVersionResource($version))->resolve($request),
        ], "Submitted. Your receipt code is {$version->receipt_code}.");
    }

    public function show(Request $request, Submission $submission): JsonResponse
    {
        $this->authorize('view', $submission);

        $submission->load(['assignment.course', 'assignment.rubric', 'student', 'currentVersion', 'versions', 'rubricScores']);

        return ApiResponse::ok(new SubmissionResource($submission));
    }

    public function versions(Request $request, Submission $submission): JsonResponse
    {
        $this->authorize('view', $submission);

        return ApiResponse::ok(SubmissionVersionResource::collection($submission->versions()->get())->resolve($request));
    }
}
