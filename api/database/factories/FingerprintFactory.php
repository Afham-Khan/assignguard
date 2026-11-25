<?php

namespace Database\Factories;

use App\Models\Document;
use App\Models\Fingerprint;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Fingerprint>
 */
class FingerprintFactory extends Factory
{
    public function definition(): array
    {
        return [
            'document_id' => Document::factory(),
            'hash' => fake()->numberBetween(1, PHP_INT_MAX >> 4),
            'position' => fake()->numberBetween(0, 500),
        ];
    }
}
