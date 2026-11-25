<?php

namespace App\Services\Similarity;

/** Tokens + winnowed fingerprints of one document (the fingerprints are what goes into the fingerprints table). */
final readonly class DocumentFingerprint
{
    /**
     * @param  list<array{0: string, 1: int, 2: int}>  $tokens
     * @param  list<array{0: int, 1: int}>  $fingerprints
     */
    public function __construct(
        public array $tokens,
        public array $fingerprints,
    ) {}
}
