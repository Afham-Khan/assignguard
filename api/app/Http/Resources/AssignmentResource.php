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
            'closes_at' => $this->closesAt()->toIso8601ZuluString(),
            'is_open' => $this->isAcceptingSubmissions(),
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
            'created_at' => $this->created_at?->toIso8601ZuluString(),
            'updated_at' => $this->updated_at?->toIso8601ZuluString(),
        ];
    }
}
