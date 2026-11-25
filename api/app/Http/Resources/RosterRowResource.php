<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One row of the teacher's submissions table: a student and their submission (null = missing).
 *
 * @mixin User
 */
class RosterRowResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $submission = $this->rosterSubmission;

        return [
            'student' => [
                'id' => $this->id,
                'name' => $this->name,
                'initials' => $this->initials(),
                'email' => $this->email,
                'student_no' => $this->student_no,
            ],
            'enrolled' => (bool) $this->is_enrolled,
            'status' => $this->roster_status ?? $submission?->status->value ?? 'missing',
            'top_match_id' => $this->top_match_id,
            'submission' => $submission ? new SubmissionResource($submission) : null,
        ];
    }
}
