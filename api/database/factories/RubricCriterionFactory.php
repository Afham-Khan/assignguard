<?php

namespace Database\Factories;

use App\Models\Assignment;
use App\Models\RubricCriterion;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<RubricCriterion>
 */
class RubricCriterionFactory extends Factory
{
    public function definition(): array
    {
        return [
            'assignment_id' => Assignment::factory(),
            'title' => fake()->randomElement(['Correctness', 'Code quality', 'Documentation', 'Testing', 'Presentation']),
            'description' => fake()->sentence(),
            'max_points' => 25,
            'position' => 0,
        ];
    }
}
