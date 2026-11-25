<?php

namespace Database\Factories;

use App\Models\Course;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Course>
 */
class CourseFactory extends Factory
{
    public function definition(): array
    {
        return [
            'code' => fake()->randomElement(['SE', 'CS', 'IT']).'-'.fake()->numberBetween(100, 499),
            'title' => fake()->randomElement(['Web Engineering', 'Data Structures', 'Operating Systems', 'Software Quality Engineering', 'Database Systems']),
            'section' => fake()->randomElement(['A', 'B', null]),
            'term' => 'Fall 2026',
            'description' => fake()->sentence(12),
            'teacher_id' => User::factory()->teacher(),
            'join_code' => fn () => Course::generateJoinCode(),
            'join_enabled' => true,
            'archived_at' => null,
        ];
    }

    public function archived(): static
    {
        return $this->state(fn () => ['archived_at' => now()]);
    }

    public function joinDisabled(): static
    {
        return $this->state(fn () => ['join_enabled' => false]);
    }
}
