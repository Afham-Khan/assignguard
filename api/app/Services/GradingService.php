<?php

namespace App\Services;

use App\Enums\FeedbackSource;
use App\Enums\SubmissionStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Assignment;
use App\Models\Submission;
use App\Models\User;
use App\Notifications\GradesReleased;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class GradingService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * Save a grade. With a rubric, raw = sum of criterion points (one score per criterion, each ≤ its max);
     * without one, raw is entered directly (≤ max_points). Late penalty per ARCHITECTURE §6.
     * Editing a released grade is allowed, audited, and re-notifies the student.
     *
     * @param  array{scores?: list<array{criterion_id: int, points: numeric, comment?: ?string}>, raw_score?: numeric, feedback?: ?string, feedback_source?: ?string}  $data
     */
    public function grade(Submission $submission, User $grader, array $data): Submission
    {
        $assignment = $submission->assignment()->with('rubric')->firstOrFail();
        $criteria = $assignment->rubric->keyBy('id');

        if ($criteria->isNotEmpty()) {
            $scores = collect($data['scores'] ?? [])->keyBy('criterion_id');
            $this->assertRubricScores($criteria, $scores);
            $raw = $scores->sum(fn (array $s) => (float) $s['points']);
        } else {
            if (! array_key_exists('raw_score', $data) || $data['raw_score'] === null) {
                throw ValidationException::withMessages(['raw_score' => 'Enter a score.']);
            }
            if ((float) $data['raw_score'] > (float) $assignment->max_points) {
                throw ValidationException::withMessages(['raw_score' => "The score cannot be more than {$assignment->max_points}."]);
            }
            $scores = collect();
            $raw = (float) $data['raw_score'];
        }

        [$penalty, $final] = $this->applyLatePenalty($raw, $submission->late_days, (float) $assignment->late_penalty_per_day);

        $wasReleased = $submission->isReleased();
        $previous = $submission->final_score;

        DB::transaction(function () use ($submission, $grader, $data, $scores, $raw, $penalty, $final, $wasReleased) {
            $submission->rubricScores()->delete();
            foreach ($scores as $score) {
                $submission->rubricScores()->create([
                    'criterion_id' => $score['criterion_id'],
                    'points' => round((float) $score['points'], 2),
                    'comment' => $score['comment'] ?? null,
                ]);
            }

            $submission->update([
                'status' => $wasReleased ? SubmissionStatus::Returned : SubmissionStatus::Graded,
                'raw_score' => round($raw, 2),
                'penalty' => $penalty,
                'final_score' => $final,
                'feedback' => $data['feedback'] ?? null,
                'feedback_source' => $data['feedback_source'] ?? FeedbackSource::Manual->value,
                'graded_by' => $grader->id,
                'graded_at' => now(),
            ]);
        });

        $this->audit->log($wasReleased ? 'grade.updated_after_release' : 'grade.saved', $submission, [
            'raw_score' => round($raw, 2),
            'penalty' => $penalty,
            'final_score' => $final,
            'previous_final_score' => $previous !== null ? (float) $previous : null,
            'feedback_source' => $submission->feedback_source?->value,
        ]);

        if ($wasReleased) {
            $submission->student()->firstOrFail()->notify(new GradesReleased($submission, updated: true));
        }

        return $submission->load('rubricScores');
    }

    /** penalty = min(raw, raw × late_days × rate / 100); final = raw − penalty. */
    public function applyLatePenalty(float $raw, int $lateDays, float $ratePerDay): array
    {
        $penalty = round(min($raw, $raw * $lateDays * $ratePerDay / 100), 2);

        return [$penalty, round($raw - $penalty, 2)];
    }

    public function release(Submission $submission): bool
    {
        if (! $submission->isGraded()) {
            throw new BusinessRuleException('not-graded', 'Grade this submission before releasing it.');
        }

        if ($submission->isReleased()) {
            return false;
        }

        $submission->update(['status' => SubmissionStatus::Returned, 'released_at' => now()]);
        $this->audit->log('grade.released', $submission, ['final_score' => (float) $submission->final_score]);
        $submission->student()->firstOrFail()->notify(new GradesReleased($submission));

        return true;
    }

    /** Release every graded-but-hidden submission of the assignment. Returns how many were released. */
    public function releaseAll(Assignment $assignment): int
    {
        $submissions = $assignment->submissions()
            ->with('student')
            ->whereNotNull('graded_at')
            ->whereNull('released_at')
            ->get();

        if ($submissions->isEmpty()) {
            return 0;
        }

        DB::transaction(fn () => $assignment->submissions()
            ->whereKey($submissions->modelKeys())
            ->update(['status' => SubmissionStatus::Returned->value, 'released_at' => now()]));

        foreach ($submissions as $submission) {
            $submission->refresh();
            $submission->student->notify(new GradesReleased($submission->setRelation('assignment', $assignment)));
        }

        $this->audit->log('grade.released_bulk', $assignment, ['count' => $submissions->count()]);

        return $submissions->count();
    }

    private function assertRubricScores(Collection $criteria, Collection $scores): void
    {
        $errors = [];

        foreach ($criteria as $id => $criterion) {
            $score = $scores->get($id);
            if ($score === null) {
                $errors["scores.{$id}"] = "Score the criterion \"{$criterion->title}\".";
            } elseif ((float) $score['points'] > (float) $criterion->max_points) {
                $errors["scores.{$id}"] = "\"{$criterion->title}\" allows at most {$criterion->max_points} points.";
            }
        }

        if ($scores->keys()->diff($criteria->keys())->isNotEmpty()) {
            $errors['scores'] = 'Some scores do not belong to this assignment\'s rubric.';
        }

        if ($errors) {
            throw ValidationException::withMessages($errors);
        }
    }
}
