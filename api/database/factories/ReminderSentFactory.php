<?php

namespace Database\Factories;

use App\Models\Assignment;
use App\Models\ReminderSent;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ReminderSent>
 */
class ReminderSentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'assignment_id' => Assignment::factory(),
            'student_id' => User::factory()->student(),
            'kind' => '24h',
        ];
    }
}
