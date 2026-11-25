<?php

namespace App\Http\Resources;

use App\Models\Course;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Course */
class CourseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $canManage = $user && ($user->isAdmin() || $user->id === $this->teacher_id);

        return [
            'id' => $this->id,
            'code' => $this->code,
            'title' => $this->title,
            'section' => $this->section,
            'term' => $this->term,
            'description' => $this->description,
            'teacher_id' => $this->teacher_id,
            'teacher' => $this->whenLoaded('teacher', fn () => [
                'id' => $this->teacher->id,
                'name' => $this->teacher->name,
                'email' => $this->teacher->email,
            ]),
            'join_code' => $this->when($canManage, $this->join_code),
            'join_enabled' => $this->join_enabled,
            'is_archived' => $this->isArchived(),
            'archived_at' => $this->archived_at?->toIso8601ZuluString(),
            'students_count' => $this->whenCounted('students'),
            'assignments_count' => $this->whenCounted('assignments'),
            'pending_grading_count' => $this->whenCounted('pending_grading'),
            'next_due' => $this->when($this->relationLoaded('nextDue'), fn () => $this->nextDue ? [
                'id' => $this->nextDue->id,
                'title' => $this->nextDue->title,
                'due_at' => $this->nextDue->due_at?->toIso8601ZuluString(),
                'closes_at' => $this->nextDue->closesAt()?->toIso8601ZuluString(),
                'submitted' => (bool) $this->nextDue->submitted,
            ] : null),
            'created_at' => $this->created_at?->toIso8601ZuluString(),
            'updated_at' => $this->updated_at?->toIso8601ZuluString(),
        ];
    }
}
