<?php

namespace App\Models;

use App\Enums\MatchReview;
use Database\Factories\SimilarityMatchFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'assignment_id', 'document_a_id', 'document_b_id', 'submission_a_id', 'submission_b_id', 'score',
    'a_coverage', 'b_coverage', 'shared_fingerprints', 'passages', 'review_status', 'review_note',
    'reviewed_by', 'reviewed_at',
])]
class SimilarityMatch extends Model
{
    /** @use HasFactory<SimilarityMatchFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'score' => 'decimal:1',
            'a_coverage' => 'decimal:1',
            'b_coverage' => 'decimal:1',
            'shared_fingerprints' => 'integer',
            'passages' => 'array',
            'review_status' => MatchReview::class,
            'reviewed_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Assignment, $this> */
    public function assignment(): BelongsTo
    {
        return $this->belongsTo(Assignment::class);
    }

    /** @return BelongsTo<Document, $this> */
    public function documentA(): BelongsTo
    {
        return $this->belongsTo(Document::class, 'document_a_id');
    }

    /** @return BelongsTo<Document, $this> */
    public function documentB(): BelongsTo
    {
        return $this->belongsTo(Document::class, 'document_b_id');
    }

    /** @return BelongsTo<Submission, $this> */
    public function submissionA(): BelongsTo
    {
        return $this->belongsTo(Submission::class, 'submission_a_id');
    }

    /** @return BelongsTo<Submission, $this> */
    public function submissionB(): BelongsTo
    {
        return $this->belongsTo(Submission::class, 'submission_b_id');
    }

    /** @return BelongsTo<User, $this> */
    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function isAgainstReference(): bool
    {
        // Pairs are stored with document_a_id < document_b_id, so the reference can be on either side.
        return $this->submission_a_id === null || $this->submission_b_id === null;
    }

    public function involves(Submission $submission): bool
    {
        return in_array($submission->id, [$this->submission_a_id, $this->submission_b_id], true);
    }

    #[Scope]
    protected function pendingReview(Builder $query): void
    {
        $query->where('review_status', MatchReview::Pending->value);
    }

    #[Scope]
    protected function atLeast(Builder $query, float|int $score): void
    {
        $query->where('score', '>=', $score);
    }

    #[Scope]
    protected function forSubmission(Builder $query, int $submissionId): void
    {
        $query->where(fn (Builder $q) => $q
            ->where('submission_a_id', $submissionId)
            ->orWhere('submission_b_id', $submissionId));
    }
}
