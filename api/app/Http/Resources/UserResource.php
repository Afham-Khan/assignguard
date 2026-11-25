<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/** @mixin User */
class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'initials' => $this->initials(),
            'email' => $this->email,
            'role' => $this->role,
            'student_no' => $this->student_no,
            'department' => $this->department,
            'is_active' => $this->is_active,
            'last_login_at' => $this->last_login_at?->toIso8601ZuluString(),
            'created_at' => $this->created_at?->toIso8601ZuluString(),
            'submissions_count' => $this->whenCounted('submissions'),
            'average_score' => $this->whenAggregated('submissions', 'final_score', 'avg', fn ($avg) => round((float) $avg, 2)),
            'joined_at' => $this->whenPivotLoaded('course_student', fn () => $this->pivot->joined_at
                ? Carbon::parse($this->pivot->joined_at)->toIso8601ZuluString()
                : null),
        ];
    }
}
