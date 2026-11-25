<?php

namespace App\Models;

use App\Enums\AssignmentKind;
use App\Enums\AssignmentStatus;
use Database\Factories\AssignmentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

#[Fillable([
    'course_id', 'title', 'instructions', 'kind', 'status', 'publish_at', 'announced_at', 'due_at', 'late_until',
    'late_penalty_per_day', 'max_points', 'allowed_extensions', 'max_file_mb', 'max_attempts',
    'similarity_enabled', 'similarity_threshold', 'show_similarity_to_students', 'starter_text', 'created_by',
])]
class Assignment extends Model
{
    /** @use HasFactory<AssignmentFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'kind' => AssignmentKind::class,
            'status' => AssignmentStatus::class,
            'publish_at' => 'datetime',
            'announced_at' => 'datetime',
            'due_at' => 'datetime',
            'late_until' => 'datetime',
            'late_penalty_per_day' => 'decimal:2',
            'max_points' => 'decimal:2',
            'allowed_extensions' => 'array',
            'max_file_mb' => 'integer',
            'max_attempts' => 'integer',
            'similarity_enabled' => 'boolean',
            'similarity_threshold' => 'integer',
            'show_similarity_to_students' => 'boolean',
        ];
    }

    /** @return BelongsTo<Course, $this> */
    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    /** @return BelongsTo<User, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** @return HasMany<RubricCriterion, $this> */
    public function rubric(): HasMany
    {
        return $this->hasMany(RubricCriterion::class)->orderBy('position');
    }

    /** @return HasMany<AssignmentFile, $this> */
    public function files(): HasMany
    {
        return $this->hasMany(AssignmentFile::class);
    }

    /** @return HasMany<Submission, $this> */
    public function submissions(): HasMany
    {
        return $this->hasMany(Submission::class);
    }

    /** @return HasMany<SimilarityMatch, $this> */
    public function similarityMatches(): HasMany
    {
        return $this->hasMany(SimilarityMatch::class);
    }

    public function isDraft(): bool
    {
        return $this->status === AssignmentStatus::Draft;
    }

    public function isVisibleToStudents(?Carbon $at = null): bool
    {
        $at ??= now();

        return $this->status !== AssignmentStatus::Draft
            && ($this->publish_at === null || $this->publish_at->lte($at));
    }

    public function closesAt(): ?Carbon
    {
        return $this->late_until ?? $this->due_at;
    }

    /**
     * Late joiners: a student who joined the course after the assignment closed was never asked to do it,
     * so it is "not_required" for them instead of "missing".
     */
    public function isRequiredFor(Carbon|string|null $joinedAt): bool
    {
        $closesAt = $this->closesAt();

        return $closesAt === null || $joinedAt === null || Carbon::parse($joinedAt)->lte($closesAt);
    }

    /** Closed by the teacher or past the last moment a file is accepted: no submission now means "missing". */
    public function isOver(?Carbon $at = null): bool
    {
        return $this->status === AssignmentStatus::Closed || (bool) $this->closesAt()?->lt($at ?? now());
    }

    public function isPastDue(?Carbon $at = null): bool
    {
        return $this->due_at !== null && ($at ?? now())->gt($this->due_at);
    }

    public function hasSubmissions(): bool
    {
        return $this->submissions()->exists();
    }

    public function hasGrades(): bool
    {
        return $this->submissions()->whereNotNull('graded_at')->exists();
    }

    public function isAcceptingSubmissions(?Carbon $at = null): bool
    {
        $at ??= now();

        return $this->status === AssignmentStatus::Published
            && ($this->publish_at === null || $this->publish_at->lte($at))
            && $this->closesAt() !== null
            && $at->lte($this->closesAt());
    }

    #[Scope]
    protected function published(Builder $query): void
    {
        $query->where($query->qualifyColumn('status'), AssignmentStatus::Published->value)
            ->where(fn (Builder $q) => $q->whereNull($q->qualifyColumn('publish_at'))->orWhere($q->qualifyColumn('publish_at'), '<=', now()));
    }

    #[Scope]
    protected function open(Builder $query): void
    {
        $query->published()
            ->whereRaw('COALESCE(assignments.late_until, assignments.due_at) >= ?', [now()]);
    }

    #[Scope]
    protected function visibleToStudents(Builder $query): void
    {
        $query->where($query->qualifyColumn('status'), '!=', AssignmentStatus::Draft->value)
            ->where(fn (Builder $q) => $q->whereNull($q->qualifyColumn('publish_at'))->orWhere($q->qualifyColumn('publish_at'), '<=', now()));
    }

    #[Scope]
    protected function awaitingAnnouncement(Builder $query): void
    {
        $query->published()->whereNull('announced_at');
    }

    #[Scope]
    protected function dueBetween(Builder $query, Carbon $from, Carbon $to): void
    {
        $query->whereBetween('due_at', [$from, $to]);
    }

    #[Scope]
    protected function search(Builder $query, ?string $term): void
    {
        $query->when($term, fn (Builder $q) => $q->where('title', 'ilike', "%{$term}%"));
    }
}
