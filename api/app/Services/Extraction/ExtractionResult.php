<?php

namespace App\Services\Extraction;

/**
 * Outcome of turning an uploaded file into plain text.
 * `status` maps 1:1 onto documents.status (ready|empty|failed).
 */
final readonly class ExtractionResult
{
    public const READY = 'ready';

    public const EMPTY = 'empty';

    public const FAILED = 'failed';

    public function __construct(
        public string $text,
        public int $wordCount,
        public string $status,
        public ?string $error = null,
        public bool $truncated = false,
    ) {}

    public static function failed(string $error): self
    {
        return new self('', 0, self::FAILED, $error);
    }

    public function isReady(): bool
    {
        return $this->status === self::READY;
    }

    /** @return array{text: string, word_count: int, status: string, error: ?string, truncated: bool} */
    public function toArray(): array
    {
        return [
            'text' => $this->text,
            'word_count' => $this->wordCount,
            'status' => $this->status,
            'error' => $this->error,
            'truncated' => $this->truncated,
        ];
    }
}
