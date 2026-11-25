<?php

namespace Database\Factories;

use App\Enums\MatchReview;
use App\Models\Assignment;
use App\Models\Document;
use App\Models\SimilarityMatch;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SimilarityMatch>
 */
class SimilarityMatchFactory extends Factory
{
    public function definition(): array
    {
        return [
            'assignment_id' => Assignment::factory(),
            'document_a_id' => fn (array $attributes) => Document::factory()->create(['assignment_id' => $attributes['assignment_id']])->id,
            'document_b_id' => fn (array $attributes) => Document::factory()->create(['assignment_id' => $attributes['assignment_id']])->id,
            'submission_a_id' => null,
            'submission_b_id' => null,
            'score' => fake()->randomFloat(1, 5, 95),
            'a_coverage' => fake()->randomFloat(1, 5, 95),
            'b_coverage' => fake()->randomFloat(1, 5, 95),
            'shared_fingerprints' => fake()->numberBetween(3, 120),
            'passages' => [['a' => [0, 120], 'b' => [40, 160]]],
            'review_status' => MatchReview::Pending,
        ];
    }

    public function reviewed(MatchReview $status = MatchReview::Confirmed): static
    {
        return $this->state(fn () => [
            'review_status' => $status,
            'review_note' => fake()->sentence(),
            'reviewed_at' => now(),
        ]);
    }
}
