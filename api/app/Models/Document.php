<?php

namespace App\Models;

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use Database\Factories\DocumentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['source', 'course_id', 'assignment_id', 'text', 'word_count', 'fingerprint_count', 'status', 'error'])]
#[Hidden(['text'])]
class Document extends Model
{
    /** @use HasFactory<DocumentFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'source' => DocumentSource::class,
            'status' => DocumentStatus::class,
            'word_count' => 'integer',
            'fingerprint_count' => 'integer',
        ];
    }

    /** @return BelongsTo<Course, $this> */
    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    /** @return BelongsTo<Assignment, $this> */
    public function assignment(): BelongsTo
    {
        return $this->belongsTo(Assignment::class);
    }

    /** @return HasMany<Fingerprint, $this> */
    public function fingerprints(): HasMany
    {
        return $this->hasMany(Fingerprint::class);
    }

    /** @return HasOne<SubmissionVersion, $this> */
    public function submissionVersion(): HasOne
    {
        return $this->hasOne(SubmissionVersion::class);
    }

    /** @return HasOne<ReferenceDocument, $this> */
    public function referenceDocument(): HasOne
    {
        return $this->hasOne(ReferenceDocument::class);
    }

    #[Scope]
    protected function ready(Builder $query): void
    {
        $query->where('status', DocumentStatus::Ready->value);
    }

    #[Scope]
    protected function fromSource(Builder $query, DocumentSource $source): void
    {
        $query->where('source', $source->value);
    }
}
