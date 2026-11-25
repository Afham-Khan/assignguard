<?php

namespace Database\Factories;

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use App\Models\Assignment;
use App\Models\Document;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Document>
 */
class DocumentFactory extends Factory
{
    public function definition(): array
    {
        $text = fake()->paragraphs(4, true);

        return [
            'source' => DocumentSource::Submission,
            'assignment_id' => Assignment::factory(),
            'course_id' => fn (array $attributes) => Assignment::find($attributes['assignment_id'])->course_id,
            'text' => $text,
            'word_count' => str_word_count($text),
            'fingerprint_count' => 0,
            'status' => DocumentStatus::Ready,
            'error' => null,
        ];
    }

    public function pending(): static
    {
        return $this->state(fn () => ['status' => DocumentStatus::Pending]);
    }

    public function reference(): static
    {
        return $this->state(fn () => ['source' => DocumentSource::Reference]);
    }

    public function starter(): static
    {
        return $this->state(fn () => ['source' => DocumentSource::Starter]);
    }
}
