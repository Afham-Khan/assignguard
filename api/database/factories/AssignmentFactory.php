<?php

namespace Database\Factories;

use App\Enums\AssignmentKind;
use App\Enums\AssignmentStatus;
use App\Models\Assignment;
use App\Models\Course;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Assignment>
 */
class AssignmentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'course_id' => Course::factory(),
            'title' => fake()->sentence(4),
            'instructions' => fake()->paragraphs(2, true),
            'kind' => AssignmentKind::Text,
            'status' => AssignmentStatus::Published,
            'publish_at' => null,
            'due_at' => now()->addWeek(),
            'late_until' => null,
            'late_penalty_per_day' => 10,
            'max_points' => 100,
            'allowed_extensions' => ['pdf', 'docx', 'txt'],
            'max_file_mb' => 10,
            'max_attempts' => 3,
            'similarity_enabled' => true,
            'similarity_threshold' => 40,
            'show_similarity_to_students' => false,
            'starter_text' => null,
            'created_by' => fn (array $attributes) => Course::find($attributes['course_id'])->teacher_id,
        ];
    }

    public function draft(): static
    {
        return $this->state(fn () => ['status' => AssignmentStatus::Draft]);
    }

    public function closed(): static
    {
        return $this->state(fn () => ['status' => AssignmentStatus::Closed, 'due_at' => now()->subWeek()]);
    }

    public function pastDue(): static
    {
        return $this->state(fn () => ['due_at' => now()->subDays(2), 'late_until' => null]);
    }

    public function withGracePeriod(int $days = 3): static
    {
        return $this->state(fn (array $attributes) => [
            'late_until' => $attributes['due_at']->copy()->addDays($days),
        ]);
    }

    public function scheduled(): static
    {
        return $this->state(fn () => ['publish_at' => now()->addDays(2), 'due_at' => now()->addWeeks(2)]);
    }

    public function code(): static
    {
        return $this->state(fn () => [
            'kind' => AssignmentKind::Code,
            'allowed_extensions' => ['py', 'java', 'cpp', 'c', 'js', 'zip'],
        ]);
    }
}
