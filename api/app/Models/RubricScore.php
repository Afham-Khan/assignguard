<?php

namespace App\Models;

use Database\Factories\RubricScoreFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['submission_id', 'criterion_id', 'points', 'comment'])]
class RubricScore extends Model
{
    /** @use HasFactory<RubricScoreFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'points' => 'decimal:2',
        ];
    }

    /** @return BelongsTo<Submission, $this> */
    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class);
    }

    /** @return BelongsTo<RubricCriterion, $this> */
    public function criterion(): BelongsTo
    {
        return $this->belongsTo(RubricCriterion::class, 'criterion_id');
    }
}
