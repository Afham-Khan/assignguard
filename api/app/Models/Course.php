<?php

namespace App\Models;

use Database\Factories\CourseFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Support\Str;

#[Fillable(['code', 'title', 'section', 'term', 'description', 'teacher_id', 'join_code', 'join_enabled', 'archived_at'])]
class Course extends Model
{
    /** @use HasFactory<CourseFactory> */
    use HasFactory;

    private const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    protected function casts(): array
    {
        return [
            'join_enabled' => 'boolean',
            'archived_at' => 'datetime',
        ];
    }

    public static function generateJoinCode(): string
    {
        do {
            $code = collect(range(1, 8))
                ->map(fn () => self::JOIN_CODE_ALPHABET[random_int(0, strlen(self::JOIN_CODE_ALPHABET) - 1)])
                ->implode('');
        } while (static::where('join_code', $code)->exists());

        return $code;
    }

    public static function normalizeJoinCode(string $code): string
    {
        return Str::upper(preg_replace('/[^A-Za-z0-9]/', '', $code));
    }

    public function isArchived(): bool
    {
        return $this->archived_at !== null;
    }

    /** @return BelongsTo<User, $this> */
    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    /** @return BelongsToMany<User, $this> */
    public function students(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'course_student', 'course_id', 'student_id')
            ->withPivot('joined_at')
            ->withTimestamps();
    }

    /** @return HasMany<Assignment, $this> */
    public function assignments(): HasMany
    {
        return $this->hasMany(Assignment::class);
    }

    /** @return HasManyThrough<Submission, Assignment, $this> */
    public function submissions(): HasManyThrough
    {
        return $this->hasManyThrough(Submission::class, Assignment::class);
    }

    /** @return HasMany<Announcement, $this> */
    public function announcements(): HasMany
    {
        return $this->hasMany(Announcement::class);
    }

    /** @return HasMany<ReferenceDocument, $this> */
    public function referenceDocuments(): HasMany
    {
        return $this->hasMany(ReferenceDocument::class);
    }

    public function hasStudent(User $user): bool
    {
        return $this->students()->whereKey($user->getKey())->exists();
    }

    #[Scope]
    protected function active(Builder $query): void
    {
        $query->whereNull('archived_at');
    }

    #[Scope]
    protected function archived(Builder $query): void
    {
        $query->whereNotNull('archived_at');
    }

    #[Scope]
    protected function visibleTo(Builder $query, User $user): void
    {
        match (true) {
            $user->isAdmin() => null,
            $user->isTeacher() => $query->where('teacher_id', $user->id),
            default => $query->whereHas('students', fn (Builder $q) => $q->whereKey($user->id)),
        };
    }

    #[Scope]
    protected function search(Builder $query, ?string $term): void
    {
        $query->when($term, fn (Builder $q) => $q->where(fn (Builder $w) => $w
            ->where('code', 'ilike', "%{$term}%")
            ->orWhere('title', 'ilike', "%{$term}%")
            ->orWhere('term', 'ilike', "%{$term}%")));
    }
}
