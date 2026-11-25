<?php

namespace App\Services\Ai;

use App\Enums\FeedbackSource;
use App\Models\RubricCriterion;
use App\Models\Submission;
use App\Services\AuditLogger;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * Chooses the drafter: Gemini when a key is set and the admin has AI enabled, otherwise (or on any
 * error/timeout/bad answer) the rule-based template. The teacher always edits and approves the draft.
 */
class FeedbackDraftService
{
    public const EXCERPT_CHARS = 6000;

    public function __construct(
        private readonly GeminiClient $gemini,
        private readonly GeminiFeedbackDrafter $geminiDrafter,
        private readonly TemplateFeedbackDrafter $templateDrafter,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  list<array{criterion_id: int, points: float}>|null  $scores  unsaved rubric points from the grading form
     * @return array{draft: string, source: string, fallback_reason: ?string}
     */
    public function draft(Submission $submission, ?array $scores = null, ?float $rawScore = null): array
    {
        $context = $this->context($submission, $scores, $rawScore);
        $source = FeedbackSource::Template;
        $reason = $this->gemini->unavailableReason();
        $draft = null;

        if ($reason === null) {
            try {
                $draft = $this->geminiDrafter->draft($context);
                $source = FeedbackSource::Gemini;
            } catch (AiException $e) {
                $reason = $e->reason;
                Log::warning('AI feedback draft fell back to template.', ['reason' => $e->reason, 'submission_id' => $submission->id]);
            }
        }

        $draft ??= $this->templateDrafter->draft($context);
        $this->audit->log('ai.feedback_drafted', $submission, ['source' => $source->value, 'fallback_reason' => $reason]);

        return ['draft' => $draft, 'source' => $source->value, 'fallback_reason' => $source === FeedbackSource::Gemini ? null : $reason];
    }

    /** @param  list<array{criterion_id: int, points: float}>|null  $scores */
    public function context(Submission $submission, ?array $scores = null, ?float $rawScore = null): FeedbackContext
    {
        $submission->loadMissing(['assignment.rubric', 'rubricScores', 'currentVersion.document', 'student']);
        $assignment = $submission->assignment;

        $awarded = $scores !== null
            ? collect($scores)->mapWithKeys(fn (array $s) => [(int) $s['criterion_id'] => (float) $s['points']])
            : $submission->rubricScores->mapWithKeys(fn ($s) => [$s->criterion_id => (float) $s->points]);
        $this->assertScoresFit($assignment->rubric->keyBy('id')->all(), $awarded->all());

        $criteria = $assignment->rubric->map(fn (RubricCriterion $c) => [
            'title' => $c->title,
            'description' => $c->description,
            'max_points' => (float) $c->max_points,
            'points' => $awarded->get($c->id),
        ])->values()->all();

        $rawScore ??= $awarded->isNotEmpty() && $awarded->count() === count($criteria)
            ? (float) $awarded->sum()
            : ($submission->raw_score !== null ? (float) $submission->raw_score : null);

        return new FeedbackContext(
            assignmentTitle: $assignment->title,
            instructions: $assignment->instructions,
            maxPoints: (float) $assignment->max_points,
            criteria: $criteria,
            rawScore: $rawScore,
            submissionText: $this->excerpt($submission),
            isLate: $submission->is_late,
            lateDays: $submission->late_days,
            latePenaltyPerDay: (float) $assignment->late_penalty_per_day,
            flagged: $submission->flagged,
        );
    }

    /** First EXCERPT_CHARS characters, with the student's name, email and student number removed. */
    private function excerpt(Submission $submission): string
    {
        $text = mb_substr((string) $submission->currentVersion?->document?->text, 0, self::EXCERPT_CHARS);
        $student = $submission->student;

        $needles = collect([$student->email, $student->student_no, $student->name])
            ->merge(preg_split('/\s+/', (string) $student->name))
            ->filter(fn (?string $part) => $part !== null && mb_strlen($part) >= 3)
            ->sortByDesc(fn (string $part) => mb_strlen($part))
            ->map(fn (string $part) => '/\b'.preg_quote($part, '/').'\b/iu');

        return $needles->isEmpty() ? $text : (string) preg_replace($needles->all(), '[student]', $text);
    }

    /**
     * @param  array<int, RubricCriterion>  $rubric
     * @param  array<int, float>  $awarded
     */
    private function assertScoresFit(array $rubric, array $awarded): void
    {
        $errors = [];
        foreach ($awarded as $criterionId => $points) {
            $criterion = $rubric[$criterionId] ?? null;
            if ($criterion === null) {
                $errors['scores'][] = 'A criterion does not belong to this assignment\'s rubric.';
            } elseif ($points > (float) $criterion->max_points) {
                $errors['scores'][] = "Points for \"{$criterion->title}\" cannot exceed {$criterion->max_points}.";
            }
        }

        if ($errors) {
            throw ValidationException::withMessages($errors);
        }
    }
}
