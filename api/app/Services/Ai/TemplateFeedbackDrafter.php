<?php

namespace App\Services\Ai;

/** Deterministic, rule-based feedback: works without any AI provider and is the fallback for Gemini. */
class TemplateFeedbackDrafter implements FeedbackDrafter
{
    private const CRITERION_PHRASES = [
        [0.85, 'excellent work; this part fully meets the requirements.'],
        [0.65, 'good work, with room for more depth or precision.'],
        [0.40, 'partly met; revisit the requirements for this part and strengthen it.'],
        [0.0, 'not yet met; this part needs significant improvement.'],
    ];

    private const OVERALL_PHRASES = [
        [0.85, 'This is a strong submission overall.'],
        [0.65, 'This is a solid submission with a few areas to improve.'],
        [0.40, 'This submission meets some of the requirements, but several parts need more work.'],
        [0.0, 'This submission does not yet meet most of the requirements.'],
    ];

    public function draft(FeedbackContext $context): string
    {
        $lines = [];

        if ($context->rawScore !== null && $context->maxPoints > 0) {
            $lines[] = $this->pick(self::OVERALL_PHRASES, $context->rawScore / $context->maxPoints)
                .' You scored '.$this->points($context->rawScore).' out of '.$this->points($context->maxPoints).'.';
        }

        foreach ($context->criteria as $criterion) {
            if ($criterion['points'] === null || $criterion['max_points'] <= 0) {
                continue;
            }
            $lines[] = sprintf('%s (%s/%s): %s', $criterion['title'], $this->points($criterion['points']),
                $this->points($criterion['max_points']),
                ucfirst($this->pick(self::CRITERION_PHRASES, $criterion['points'] / $criterion['max_points'])));
        }

        if ($context->isLate && $context->lateDays > 0) {
            $lines[] = sprintf('This was submitted %d %s late, so a %s%% per-day late penalty applies to the final score.',
                $context->lateDays, $context->lateDays === 1 ? 'day' : 'days', $this->points($context->latePenaltyPerDay));
        }

        if ($context->flagged) {
            $lines[] = 'Parts of this submission closely match other work. Please come and discuss it with me before the grade is final.';
        }

        $lines[] = 'Read the comments above and ask in office hours if anything is unclear.';

        return implode("\n\n", $lines);
    }

    /** @param  list<array{0: float, 1: string}>  $phrases */
    private function pick(array $phrases, float $ratio): string
    {
        foreach ($phrases as [$min, $phrase]) {
            if ($ratio >= $min) {
                return $phrase;
            }
        }

        return end($phrases)[1];
    }

    private function points(float $value): string
    {
        return rtrim(rtrim(number_format($value, 2, '.', ''), '0'), '.');
    }
}
