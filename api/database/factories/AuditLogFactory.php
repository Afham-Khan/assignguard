<?php

namespace Database\Factories;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AuditLog>
 */
class AuditLogFactory extends Factory
{
    public function definition(): array
    {
        return [
            'actor_id' => User::factory(),
            'action' => fake()->randomElement(['auth.login', 'course.created', 'assignment.published', 'grade.released']),
            'subject_type' => null,
            'subject_id' => null,
            'meta' => [],
            'ip' => fake()->ipv4(),
            'created_at' => now(),
        ];
    }
}
