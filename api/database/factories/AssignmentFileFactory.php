<?php

namespace Database\Factories;

use App\Models\Assignment;
use App\Models\AssignmentFile;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AssignmentFile>
 */
class AssignmentFileFactory extends Factory
{
    public function definition(): array
    {
        return [
            'assignment_id' => Assignment::factory(),
            'original_name' => fake()->slug(3).'.pdf',
            'path' => 'assignment-files/'.fake()->uuid().'.pdf',
            'mime' => 'application/pdf',
            'size' => fake()->numberBetween(10_000, 2_000_000),
        ];
    }
}
