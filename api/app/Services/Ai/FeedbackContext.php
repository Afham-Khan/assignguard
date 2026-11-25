<?php

namespace App\Services\Ai;

/**
 * Everything a feedback drafter may use. Deliberately has no student name, email or id:
 * the only personal content is the (redacted, truncated) submission text.
 */
final readonly class FeedbackContext
{
    /**
     * @param  list<array{title: string, description: ?string, max_points: float, points: ?float}>  $criteria
     */
    public function __construct(
        public string $assignmentTitle,
        public ?string $instructions,
        public float $maxPoints,
        public array $criteria,
        public ?float $rawScore,
        public string $submissionText,
        public bool $isLate = false,
        public int $lateDays = 0,
        public float $latePenaltyPerDay = 0,
        public bool $flagged = false,
    ) {}

    /** @return array<string, mixed> the payload sent to the AI provider */
    public function forPrompt(): array
    {
        return [
            'assignment_title' => $this->assignmentTitle,
            'instructions' => mb_substr((string) $this->instructions, 0, 3000),
            'max_points' => $this->maxPoints,
            'awarded_points' => $this->rawScore,
            'rubric' => $this->criteria,
            'submission_excerpt' => $this->submissionText,
        ];
    }
}
