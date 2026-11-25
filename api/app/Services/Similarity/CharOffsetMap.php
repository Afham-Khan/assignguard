<?php

namespace App\Services\Similarity;

/**
 * PCRE reports byte offsets; the UI needs character offsets.
 * Matches arrive left to right, so we count characters incrementally (O(n) for the whole text).
 * Pure-ASCII text skips the work because bytes == characters.
 */
final class CharOffsetMap
{
    private readonly bool $isAscii;

    private int $lastByte = 0;

    private int $lastChar = 0;

    public function __construct(private readonly string $text)
    {
        $this->isAscii = ! preg_match('/[\x80-\xFF]/', $text);
    }

    /** @return array{0: int, 1: int} [charStart, charEnd) of a match found at $byteOffset */
    public function charRange(int $byteOffset, string $lexeme): array
    {
        if ($this->isAscii) {
            return [$byteOffset, $byteOffset + strlen($lexeme)];
        }

        $start = $this->lastChar + mb_strlen(substr($this->text, $this->lastByte, $byteOffset - $this->lastByte), 'UTF-8');
        $end = $start + mb_strlen($lexeme, 'UTF-8');

        $this->lastByte = $byteOffset + strlen($lexeme);
        $this->lastChar = $end;

        return [$start, $end];
    }
}
