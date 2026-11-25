<?php

namespace App\Models;

use Database\Factories\FingerprintFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\WithoutTimestamps;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[WithoutTimestamps]
#[Fillable(['document_id', 'hash', 'position'])]
class Fingerprint extends Model
{
    /** @use HasFactory<FingerprintFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'hash' => 'integer',
            'position' => 'integer',
        ];
    }

    /** @return BelongsTo<Document, $this> */
    public function document(): BelongsTo
    {
        return $this->belongsTo(Document::class);
    }
}
