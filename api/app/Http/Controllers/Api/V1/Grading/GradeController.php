<?php

namespace App\Http\Controllers\Api\V1\Grading;

use App\Http\Controllers\Controller;
use App\Http\Requests\Grading\GradeSubmissionRequest;
use App\Http\Resources\SubmissionResource;
use App\Models\Assignment;
use App\Models\Submission;
use App\Services\GradingService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class GradeController extends Controller
{
    public function __construct(private readonly GradingService $grading) {}

    public function update(GradeSubmissionRequest $request, Submission $submission): JsonResponse
    {
        $wasReleased = $submission->isReleased();
        $submission = $this->grading->grade($submission, $request->user(), $request->validated());

        return ApiResponse::ok(
            new SubmissionResource($submission->unsetRelation('assignment')),
            $wasReleased ? 'Grade updated. The student has been notified of the change.' : 'Grade saved. It stays hidden until you release it.',
        );
    }

    public function release(Submission $submission): JsonResponse
    {
        $this->authorize('release', $submission);

        $released = $this->grading->release($submission);

        return ApiResponse::ok(new SubmissionResource($submission->unsetRelation('assignment')), $released ? 'Grade released to the student.' : 'Grade was already released.');
    }

    public function releaseAll(Assignment $assignment): JsonResponse
    {
        $this->authorize('manage', $assignment);

        $count = $this->grading->releaseAll($assignment);

        return ApiResponse::ok(['released' => $count], $count === 0
            ? 'There were no graded submissions waiting to be released.'
            : "Released {$count} ".str('grade')->plural($count).'.');
    }
}
