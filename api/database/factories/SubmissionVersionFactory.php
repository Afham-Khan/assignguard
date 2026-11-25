<?php

namespace Database\Factories;

use App\Models\Submission;
use App\Models\SubmissionVersion;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SubmissionVersion>
 */
class SubmissionVersionFactory extends Factory
{
    public function definition(): array
    {
        return [
            'submission_id' => Submission::factory(),
            'version_no' => 1,
            'original_name' => 'report.pdf',
            'path' => 'submissions/'.fake()->uuid().'.pdf',
            'mime' => 'application/pdf',
            'size' => fake()->numberBetween(20_000, 3_000_000),
            'sha256' => hash('sha256', fake()->uuid()),
            'receipt_code' => fn () => SubmissionVersion::generateReceiptCode(),
            'document_id' => null,
            'note' => null,
            'submitted_at' => now(),
            'ip' => fake()->ipv4(),
        ];
    }
}
