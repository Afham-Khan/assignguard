<?php

namespace App\Http\Resources;

use App\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Submission */
class SubmissionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $viewer = $request->user();
        $isStaff = (bool) $viewer?->hasRole('teacher', 'admin');
        $gradeVisible = $isStaff || $this->isReleased();
        $similarityVisible = $isStaff || ($this->relationLoaded('assignment') && $this->assignment->show_similarity_to_students);

        return [
            'id' => $this->id,
            'assignment_id' => $this->assignment_id,
            'assignment' => new AssignmentResource($this->whenLoaded('assignment')),
            'student_id' => $this->student_id,
            'student' => $this->whenLoaded('student', fn () => [
                'id' => $this->student->id,
                'name' => $this->student->name,
                'initials' => $this->student->initials(),
                'email' => $this->when($isStaff, $this->student->email),
                'student_no' => $this->student->student_no,
            ]),
            'status' => $this->status,
            'attempts' => $this->attempts,
            'first_submitted_at' => $this->first_submitted_at?->toIso8601ZuluString(),
            'last_submitted_at' => $this->last_submitted_at?->toIso8601ZuluString(),
            'is_late' => $this->is_late,
            'late_days' => $this->late_days,
            'similarity' => $this->when($similarityVisible, fn () => [
                'status' => $this->similarity_status,
                'score' => $this->similarity_score !== null ? (float) $this->similarity_score : null,
                'flagged' => $this->when($isStaff, $this->flagged),
            ]),
            'grade' => $this->when($gradeVisible, fn () => [
                'raw_score' => $this->raw_score !== null ? (float) $this->raw_score : null,
                'penalty' => $this->penalty !== null ? (float) $this->penalty : null,
                'final_score' => $this->final_score !== null ? (float) $this->final_score : null,
                'feedback' => $this->feedback,
                'feedback_source' => $this->when($isStaff, $this->feedback_source),
                'graded_at' => $this->graded_at?->toIso8601ZuluString(),
                'released_at' => $this->released_at?->toIso8601ZuluString(),
            ]),
            'top_match_id' => $this->whenHas('top_match_id'),
            'is_released' => $this->isReleased(),
            'current_version' => new SubmissionVersionResource($this->whenLoaded('currentVersion')),
            'versions' => SubmissionVersionResource::collection($this->whenLoaded('versions')),
            'rubric_scores' => $this->when($gradeVisible && $this->relationLoaded('rubricScores'), fn () => $this->rubricScores->map(fn ($score) => [
                'criterion_id' => $score->criterion_id,
                'points' => (float) $score->points,
                'comment' => $score->comment,
            ])),
            'created_at' => $this->created_at?->toIso8601ZuluString(),
            'updated_at' => $this->updated_at?->toIso8601ZuluString(),
        ];
    }
}
