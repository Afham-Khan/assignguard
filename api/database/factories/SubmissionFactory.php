<?php

namespace Database\Factories;

use App\Enums\SimilarityStatus;
use App\Enums\SubmissionStatus;
use App\Models\Assignment;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Submission>
 */
class SubmissionFactory extends Factory
{
    public function definition(): array
    {
        return [
            'assignment_id' => Assignment::factory(),
            'student_id' => User::factory()->student(),
            'status' => SubmissionStatus::Submitted,
            'attempts' => 1,
            'first_submitted_at' => now()->subDay(),
            'last_submitted_at' => now()->subDay(),
            'is_late' => false,
            'late_days' => 0,
            'similarity_status' => SimilarityStatus::Pending,
            'similarity_score' => null,
            'flagged' => false,
        ];
    }

    public function flagged(float $score = 72.5): static
    {
        return $this->state(fn () => [
            'similarity_status' => SimilarityStatus::Done,
            'similarity_score' => $score,
            'flagged' => true,
        ]);
    }

    public function late(int $days = 1): static
    {
        return $this->state(fn () => ['is_late' => true, 'late_days' => $days]);
    }

    public function graded(float $raw = 80): static
    {
        return $this->state(fn () => [
            'status' => SubmissionStatus::Graded,
            'raw_score' => $raw,
            'penalty' => 0,
            'final_score' => $raw,
            'feedback' => fake()->paragraph(),
            'graded_at' => now(),
        ]);
    }

    public function released(): static
    {
        return $this->graded()->state(fn () => [
            'status' => SubmissionStatus::Returned,
            'released_at' => now(),
        ]);
    }
}
