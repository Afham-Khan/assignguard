<?php

namespace Database\Factories;

use App\Models\Announcement;
use App\Models\Course;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Announcement>
 */
class AnnouncementFactory extends Factory
{
    public function definition(): array
    {
        return [
            'course_id' => Course::factory(),
            'author_id' => fn (array $attributes) => Course::find($attributes['course_id'])->teacher_id,
            'title' => fake()->sentence(5),
            'body' => fake()->paragraph(),
            'pinned' => false,
        ];
    }

    public function pinned(): static
    {
        return $this->state(fn () => ['pinned' => true]);
    }
}
