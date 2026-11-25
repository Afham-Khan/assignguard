<?php

namespace Database\Factories;

use App\Models\Course;
use App\Models\ReferenceDocument;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ReferenceDocument>
 */
class ReferenceDocumentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'course_id' => Course::factory(),
            'assignment_id' => null,
            'title' => fake()->sentence(3),
            'original_name' => fake()->slug(2).'.pdf',
            'path' => 'references/'.fake()->uuid().'.pdf',
            'document_id' => null,
            'uploaded_by' => fn (array $attributes) => Course::find($attributes['course_id'])->teacher_id,
        ];
    }
}
