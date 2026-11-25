<?php

namespace Database\Factories;

use App\Models\RubricCriterion;
use App\Models\RubricScore;
use App\Models\Submission;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<RubricScore>
 */
class RubricScoreFactory extends Factory
{
    public function definition(): array
    {
        return [
            'submission_id' => Submission::factory(),
            'criterion_id' => RubricCriterion::factory(),
            'points' => fake()->numberBetween(5, 25),
            'comment' => fake()->sentence(),
        ];
    }
}
