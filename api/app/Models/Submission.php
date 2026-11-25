<?php

namespace App\Models;

use App\Enums\FeedbackSource;
use App\Enums\SimilarityStatus;
use App\Enums\SubmissionStatus;
use Database\Factories\SubmissionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'assignment_id', 'student_id', 'status', 'attempts', 'current_version_id', 'first_submitted_at',
    'last_submitted_at', 'is_late', 'late_days', 'similarity_status', 'similarity_score', 'flagged',
    'flag_notified_at',
    'raw_score', 'penalty', 'final_score', 'feedback', 'feedback_source', 'graded_by', 'graded_at', 'released_at',
])]
class Submission extends Model
{
    /** @use HasFactory<SubmissionFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'status' => SubmissionStatus::class,
            'similarity_status' => SimilarityStatus::class,
            'feedback_source' => FeedbackSource::class,
            'attempts' => 'integer',
            'late_days' => 'integer',
            'is_late' => 'boolean',
            'flagged' => 'boolean',
            'flag_notified_at' => 'datetime',
            'similarity_score' => 'decimal:1',
            'raw_score' => 'decimal:2',
            'penalty' => 'decimal:2',
            'final_score' => 'decimal:2',
            'first_submitted_at' => 'datetime',
            'last_submitted_at' => 'datetime',
            'graded_at' => 'datetime',
            'released_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Assignment, $this> */
    public function assignment(): BelongsTo
    {
        return $this->belongsTo(Assignment::class);
    }

    /** @return BelongsTo<User, $this> */
    public function student(): BelongsTo
    {
        return $this->belongsTo(User::class, 'student_id');
    }

    /** @return BelongsTo<User, $this> */
    public function grader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'graded_by');
    }

    /** @return HasMany<SubmissionVersion, $this> */
    public function versions(): HasMany
    {
        return $this->hasMany(SubmissionVersion::class)->orderByDesc('version_no');
    }

    /** @return BelongsTo<SubmissionVersion, $this> */
    public function currentVersion(): BelongsTo
    {
        return $this->belongsTo(SubmissionVersion::class, 'current_version_id');
    }

    /** @return HasMany<RubricScore, $this> */
    public function rubricScores(): HasMany
    {
        return $this->hasMany(RubricScore::class);
    }

    public function isReleased(): bool
    {
        return $this->released_at !== null;
    }

    public function isGraded(): bool
    {
        return $this->graded_at !== null;
    }

    #[Scope]
    protected function flagged(Builder $query): void
    {
        $query->where('flagged', true);
    }

    /**
     * "To grade": the student has uploaded a file (current version) and it is not graded yet. Used by the
     * teacher dashboard (to_grade) and course cards (pending_grading_count).
     */
    #[Scope]
    protected function awaitingGrading(Builder $query): void
    {
        $query->whereNotNull($query->qualifyColumn('current_version_id'))
            ->where($query->qualifyColumn('status'), SubmissionStatus::Submitted->value);
    }

    #[Scope]
    protected function late(Builder $query): void
    {
        $query->where('is_late', true);
    }

    #[Scope]
    protected function ungraded(Builder $query): void
    {
        $query->whereNull('graded_at');
    }

    #[Scope]
    protected function released(Builder $query): void
    {
        $query->whereNotNull('released_at');
    }

    #[Scope]
    protected function ofStatus(Builder $query, SubmissionStatus $status): void
    {
        $query->where('status', $status->value);
    }
}
