<?php

namespace App\Services\Similarity;

/**
 * Result of comparing document A with document B. Maps onto a similarity_matches row.
 * Passage offsets are character offsets (code points, end exclusive) into each document's text.
 */
final readonly class MatchResult
{
    /**
     * @param  list<array{a: array{0: int, 1: int}, b: array{0: int, 1: int}}>  $passages
     */
    public function __construct(
        public float $score,
        public float $aCoverage,
        public float $bCoverage,
        public int $sharedCount,
        public array $passages,
    ) {}

    /** @return array{score: float, a_coverage: float, b_coverage: float, shared_fingerprints: int, passages: list<array{a: array{0: int, 1: int}, b: array{0: int, 1: int}}>} */
    public function toArray(): array
    {
        return [
            'score' => $this->score,
            'a_coverage' => $this->aCoverage,
            'b_coverage' => $this->bCoverage,
            'shared_fingerprints' => $this->sharedCount,
            'passages' => $this->passages,
        ];
    }
}
