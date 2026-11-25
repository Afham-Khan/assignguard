<?php

namespace App\Http\Resources;

use App\Models\Assignment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Assignment */
class AssignmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $isStaff = (bool) $request->user()?->hasRole('teacher', 'admin');

        return [
            'id' => $this->id,
            'course_id' => $this->course_id,
            'course' => new CourseResource($this->whenLoaded('course')),
            'title' => $this->title,
            'instructions' => $this->instructions,
            'kind' => $this->kind,
            'status' => $this->status,
            'publish_at' => $this->publish_at?->toIso8601ZuluString(),
            'due_at' => $this->due_at?->toIso8601ZuluString(),
            'late_until' => $this->late_until?->toIso8601ZuluString(),
            'closes_at' => $this->closesAt()?->toIso8601ZuluString(),
            'is_open' => $this->isAcceptingSubmissions(),
            'is_past_due' => $this->isPastDue(),
            'is_scheduled' => $this->when($isStaff, fn () => ! $this->isDraft() && ! $this->isVisibleToStudents()),
            'announced_at' => $this->when($isStaff, fn () => $this->announced_at?->toIso8601ZuluString()),
            'late_penalty_per_day' => (float) $this->late_penalty_per_day,
            'max_points' => (float) $this->max_points,
            'allowed_extensions' => $this->allowed_extensions ?? [],
            'max_file_mb' => $this->max_file_mb,
            'max_attempts' => $this->max_attempts,
            'similarity_enabled' => $this->similarity_enabled,
            'similarity_threshold' => $this->when($isStaff, $this->similarity_threshold),
            'show_similarity_to_students' => $this->show_similarity_to_students,
            'starter_text' => $this->starter_text,
            'rubric' => RubricCriterionResource::collection($this->whenLoaded('rubric')),
            'files' => $this->whenLoaded('files', fn () => $this->files->map(fn ($file) => [
                'id' => $file->id,
                'original_name' => $file->original_name,
                'mime' => $file->mime,
                'size' => $file->size,
            ])),
            'submissions_count' => $this->whenCounted('submissions'),
            'counts' => $this->when($this->hasExtra('submitted_count'), fn () => [
                'enrolled' => (int) $this->resource->getAttribute('enrolled_count'),
                'submitted' => (int) $this->resource->getAttribute('submitted_count'),
                'graded' => (int) $this->resource->getAttribute('graded_count'),
                'released' => (int) $this->resource->getAttribute('released_count'),
                'flagged' => (int) $this->resource->getAttribute('flagged_count'),
                'late' => (int) $this->resource->getAttribute('late_count'),
            ]),
            'has_submissions' => $this->when($this->hasExtra('has_submissions'), fn () => (bool) $this->resource->getAttribute('has_submissions')),
            'rubric_locked' => $this->when($this->hasExtra('has_grades'), fn () => (bool) $this->resource->getAttribute('has_grades')),
            'my_submission' => $this->when(
                (bool) $request->user()?->isStudent() && $this->relationLoaded('submissions'),
                fn () => $this->submissions->first() ? new SubmissionResource($this->submissions->first()) : null,
            ),
            'created_at' => $this->created_at?->toIso8601ZuluString(),
            'updated_at' => $this->updated_at?->toIso8601ZuluString(),
        ];
    }

    private function hasExtra(string $attribute): bool
    {
        return array_key_exists($attribute, $this->resource->getAttributes());
    }
}
