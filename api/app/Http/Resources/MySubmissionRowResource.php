<?php

namespace App\Http\Resources;

use App\Models\Assignment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One row of GET me/submissions: an assignment, its course and the student's submission (null = missing).
 *
 * @mixin Assignment
 */
class MySubmissionRowResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $submission = $this->mySubmission;
        $released = (bool) $submission?->isReleased();
        $version = $submission?->currentVersion;

        return [
            'assignment' => [
                'id' => $this->id,
                'title' => $this->title,
                'due_at' => $this->due_at?->toIso8601ZuluString(),
                'closes_at' => $this->closesAt()?->toIso8601ZuluString(),
                'max_points' => (float) $this->max_points,
                'status' => $this->status,
            ],
            'course' => [
                'id' => $this->course->id,
                'code' => $this->course->code,
                'title' => $this->course->title,
            ],
            'submission_id' => $submission?->id,
            'status' => $this->row_status,
            'versions_count' => (int) ($submission?->versions_count ?? 0),
            'last_submitted_at' => $submission?->last_submitted_at?->toIso8601ZuluString(),
            'is_late' => (bool) $submission?->is_late,
            'late_days' => (int) ($submission?->late_days ?? 0),
            'released' => $released,
            'final_score' => $released && $submission->final_score !== null ? (float) $submission->final_score : null,
            'current_version' => $version ? [
                'id' => $version->id,
                'version_no' => $version->version_no,
                'receipt_code' => $version->receipt_code,
                'submitted_at' => $version->submitted_at?->toIso8601ZuluString(),
            ] : null,
        ];
    }
}
