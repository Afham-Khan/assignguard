<?php

namespace App\Models;

use Database\Factories\SubmissionVersionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

#[Fillable([
    'submission_id', 'version_no', 'original_name', 'path', 'mime', 'size', 'sha256',
    'receipt_code', 'document_id', 'note', 'submitted_at', 'ip',
])]
#[Hidden(['path', 'ip'])]
class SubmissionVersion extends Model
{
    /** @use HasFactory<SubmissionVersionFactory> */
    use HasFactory;

    private const RECEIPT_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    protected function casts(): array
    {
        return [
            'version_no' => 'integer',
            'size' => 'integer',
            'submitted_at' => 'datetime',
        ];
    }

    public static function generateReceiptCode(): string
    {
        $chunk = fn () => collect(range(1, 4))
            ->map(fn () => self::RECEIPT_ALPHABET[random_int(0, strlen(self::RECEIPT_ALPHABET) - 1)])
            ->implode('');

        do {
            $code = 'AG-'.$chunk().'-'.$chunk();
        } while (static::where('receipt_code', $code)->exists());

        return $code;
    }

    public static function normalizeReceiptCode(string $code): string
    {
        return Str::upper(trim($code));
    }

    /** @return BelongsTo<Submission, $this> */
    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class);
    }

    /** @return BelongsTo<Document, $this> */
    public function document(): BelongsTo
    {
        return $this->belongsTo(Document::class);
    }

    public function extension(): string
    {
        return Str::lower(pathinfo($this->original_name, PATHINFO_EXTENSION));
    }
}
