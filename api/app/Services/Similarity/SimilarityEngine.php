<?php

namespace App\Services\Similarity;

/**
 * Pure (DB-free) part of the similarity engine: fingerprint documents, compare two of them,
 * and turn shared fingerprints into highlightable passages.
 *
 * Typical use (the job/queue layer does the DB work around this):
 *   $doc     = $engine->analyse($text, 'text');                     // store $doc->fingerprints
 *   $exclude = $engine->starterHashes($assignment->starter_text, 'text');
 *   $result  = $engine->compare($fpA, $fpB, $tokensA, $tokensB, Winnowing::DEFAULT_K, $exclude);
 */
class SimilarityEngine
{
    /** Below this a match is "low" whatever the teacher's threshold is. */
    public const LOW_BELOW = 25;

    /** Token ranges this close together are merged into one passage (absorbs a changed word or two). */
    public const MERGE_GAP_TOKENS = 3;

    public const MAX_PASSAGES = 200;

    public function __construct(
        private readonly TextNormalizer $normalizer = new TextNormalizer,
        private readonly Winnowing $winnowing = new Winnowing,
        private readonly int $k = Winnowing::DEFAULT_K,
        private readonly int $w = Winnowing::DEFAULT_W,
    ) {}

    public function k(): int
    {
        return $this->k;
    }

    public function analyse(string $text, string $kind = TextNormalizer::KIND_TEXT, string $language = ''): DocumentFingerprint
    {
        $tokens = $this->normalizer->tokenize($text, $kind, $language);

        return new DocumentFingerprint($tokens, $this->winnowing->fingerprint($tokens, $this->k, $this->w));
    }

    /**
     * Hashes to ignore because they come from the question/template text.
     * Uses EVERY k-gram of the starter (not only its winnowed ones): where the starter text sits inside a
     * student's essay, the windows at its edges can select k-grams the starter alone never selected.
     *
     * @return list<int>
     */
    public function starterHashes(?string $starterText, string $kind = TextNormalizer::KIND_TEXT, string $language = ''): array
    {
        if ($starterText === null || trim($starterText) === '') {
            return [];
        }

        $tokens = $this->normalizer->tokenize($starterText, $kind, $language);

        return array_values(array_unique($this->winnowing->kgramHashes($tokens, $this->k)));
    }

    /** Convenience for tests, seeders and tinker: fingerprint two texts and compare them. */
    public function compareTexts(string $textA, string $textB, string $kind = TextNormalizer::KIND_TEXT, ?string $starterText = null, string $language = ''): MatchResult
    {
        $a = $this->analyse($textA, $kind, $language);
        $b = $this->analyse($textB, $kind, $language);

        return $this->compare($a->fingerprints, $b->fingerprints, $a->tokens, $b->tokens, $this->k,
            $this->starterHashes($starterText, $kind, $language));
    }

    /**
     * @param  list<array{0: int, 1: int}>  $fpA  fingerprints of A as [hash, tokenPosition]
     * @param  list<array{0: int, 1: int}>  $fpB
     * @param  list<array{0: string, 1: int, 2: int}>  $tokensA  tokens of A (same tokenization that produced $fpA)
     * @param  list<array{0: string, 1: int, 2: int}>  $tokensB
     * @param  list<int>  $excludedHashes  starter/template hashes, removed from both sides before scoring
     */
    public function compare(array $fpA, array $fpB, array $tokensA, array $tokensB, int $k, array $excludedHashes = []): MatchResult
    {
        $excluded = array_flip($excludedHashes);
        $positionsA = $this->positionsByHash($fpA, $excluded);
        $positionsB = $this->positionsByHash($fpB, $excluded);

        $countA = count($positionsA);
        $countB = count($positionsB);
        $shared = array_intersect_key($positionsA, $positionsB);
        $sharedCount = count($shared);

        if ($sharedCount === 0) {
            return new MatchResult(0.0, 0.0, 0.0, 0, []);
        }

        $passages = $this->buildPassages($shared, $positionsB, $tokensA, $tokensB, $k);

        return new MatchResult(
            score: $this->percent($sharedCount, min($countA, $countB)),
            aCoverage: $this->percent($sharedCount, $countA),
            bCoverage: $this->percent($sharedCount, $countB),
            sharedCount: $sharedCount,
            passages: $passages,
        );
    }

    /** 'low' | 'watch' | 'high' — the colour band the UI shows for a score. */
    public function band(float $score, int|float $threshold): string
    {
        return match (true) {
            $score >= $threshold => 'high',
            $score < self::LOW_BELOW => 'low',
            default => 'watch',
        };
    }

    /**
     * Distinct hashes of one side (excluded ones removed) => their token positions in ascending order.
     *
     * @param  list<array{0: int, 1: int}>  $fingerprints
     * @param  array<int, int>  $excluded
     * @return array<int, list<int>>
     */
    private function positionsByHash(array $fingerprints, array $excluded): array
    {
        $positions = [];
        foreach ($fingerprints as [$hash, $position]) {
            if (! isset($excluded[$hash])) {
                $positions[$hash][] = $position;
            }
        }
        foreach ($positions as &$list) {
            sort($list);
        }

        return $positions;
    }

    /**
     * Shared fingerprints -> passages:
     *  1. pair each A occurrence of a shared hash with a B occurrence (i-th with i-th, extras with the last),
     *  2. merge pairs that continue the same run on both sides (gap <= MERGE_GAP_TOKENS),
     *  3. grow each passage token by token while both sides keep matching, so it starts and ends exactly
     *     where the copied run does (winnowing alone only marks some k-grams inside the run),
     *  4. merge what now touches, keep the longest MAX_PASSAGES, convert tokens to character offsets.
     *
     * @param  array<int, list<int>>  $sharedA
     * @param  array<int, list<int>>  $positionsB
     * @return list<array{a: array{0: int, 1: int}, b: array{0: int, 1: int}}>
     */
    private function buildPassages(array $sharedA, array $positionsB, array $tokensA, array $tokensB, int $k): array
    {
        $pairs = [];
        foreach ($sharedA as $hash => $listA) {
            $listB = $positionsB[$hash];
            $lastA = count($listA) - 1;
            $lastB = count($listB) - 1;
            for ($i = 0, $n = max($lastA, $lastB); $i <= $n; $i++) {
                $pairs[$listA[min($i, $lastA)].':'.$listB[min($i, $lastB)]] = [$listA[min($i, $lastA)], $listB[min($i, $lastB)]];
            }
        }
        $pairs = array_values($pairs);
        usort($pairs, static fn (array $x, array $y) => $x[0] <=> $y[0] ?: $x[1] <=> $y[1]);

        $passages = $this->mergeRuns($pairs, $k);
        foreach ($passages as &$passage) {
            $passage = $this->extend($passage, $tokensA, $tokensB);
        }
        unset($passage);
        $passages = $this->mergeTouching($passages);

        if (count($passages) > self::MAX_PASSAGES) {
            usort($passages, static fn (array $x, array $y) => ($y[1] - $y[0]) <=> ($x[1] - $x[0]));
            $passages = array_slice($passages, 0, self::MAX_PASSAGES);
            usort($passages, static fn (array $x, array $y) => $x[0] <=> $y[0] ?: $x[2] <=> $y[2]);
        }

        return array_map(static fn (array $p) => [
            'a' => [$tokensA[$p[0]][1], $tokensA[$p[1] - 1][2]],
            'b' => [$tokensB[$p[2]][1], $tokensB[$p[3] - 1][2]],
        ], $passages);
    }

    /**
     * Passages are [aStart, aEnd, bStart, bEnd) token ranges. Pairs arrive sorted by A position.
     *
     * @param  list<array{0: int, 1: int}>  $pairs
     * @return list<array{0: int, 1: int, 2: int, 3: int}>
     */
    private function mergeRuns(array $pairs, int $k): array
    {
        $closed = [];
        $open = [];
        foreach ($pairs as [$a, $b]) {
            $extended = false;
            foreach ($open as $index => $passage) {
                if ($a > $passage[1] + self::MERGE_GAP_TOKENS) {
                    $closed[] = $passage;   // A has moved past it; it can never grow again.
                    unset($open[$index]);

                    continue;
                }
                if (! $extended && $b >= $passage[2] && $b <= $passage[3] + self::MERGE_GAP_TOKENS) {
                    $open[$index] = [$passage[0], max($passage[1], $a + $k), $passage[2], max($passage[3], $b + $k)];
                    $extended = true;
                }
            }
            if (! $extended) {
                $open[] = [$a, $a + $k, $b, $b + $k];
            }
        }

        return [...$closed, ...array_values($open)];
    }

    /** @param  array{0: int, 1: int, 2: int, 3: int}  $p */
    private function extend(array $p, array $tokensA, array $tokensB): array
    {
        [$aStart, $aEnd, $bStart, $bEnd] = $p;
        while ($aStart > 0 && $bStart > 0 && $tokensA[$aStart - 1][0] === $tokensB[$bStart - 1][0]) {
            $aStart--;
            $bStart--;
        }
        $countA = count($tokensA);
        $countB = count($tokensB);
        while ($aEnd < $countA && $bEnd < $countB && $tokensA[$aEnd][0] === $tokensB[$bEnd][0]) {
            $aEnd++;
            $bEnd++;
        }

        return [$aStart, $aEnd, $bStart, $bEnd];
    }

    /**
     * @param  list<array{0: int, 1: int, 2: int, 3: int}>  $passages
     * @return list<array{0: int, 1: int, 2: int, 3: int}>
     */
    private function mergeTouching(array $passages): array
    {
        $unique = [];
        foreach ($passages as $p) {
            $unique[implode(':', $p)] = $p;
        }
        $passages = array_values($unique);
        usort($passages, static fn (array $x, array $y) => $x[0] <=> $y[0] ?: $x[2] <=> $y[2]);

        $merged = [];
        foreach ($passages as $p) {
            $last = count($merged) - 1;
            if ($last >= 0) {
                $q = $merged[$last];
                $touchesA = $p[0] <= $q[1] + self::MERGE_GAP_TOKENS;
                $touchesB = $p[2] >= $q[2] && $p[2] <= $q[3] + self::MERGE_GAP_TOKENS;   // B must continue forward too
                if ($touchesA && $touchesB) {
                    $merged[$last] = [$q[0], max($q[1], $p[1]), $q[2], max($q[3], $p[3])];

                    continue;
                }
            }
            $merged[] = $p;
        }

        return $merged;
    }

    private function percent(int $part, int $whole): float
    {
        return $whole === 0 ? 0.0 : round($part / $whole * 100, 1);
    }
}
