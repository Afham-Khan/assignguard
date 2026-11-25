<?php

namespace App\Services\Similarity;

use InvalidArgumentException;

/**
 * Steps 4-5: k-gram hashing and robust winnowing
 * (Schleimer, Wilkerson & Aiken, "Winnowing: Local Algorithms for Document Fingerprinting", SIGMOD 2003).
 *
 * Guarantee: if two documents share a run of at least w + k - 1 tokens, they share at least one fingerprint.
 * Noise threshold: runs shorter than k tokens can never match.
 */
class Winnowing
{
    /** k: tokens per k-gram. 5 words is longer than common phrases ("on the other hand") but short enough to catch copied sentences. */
    public const DEFAULT_K = 5;

    /** w: hashes per window. Stores about 2/(w+1) = 40% of hashes and guarantees detection of runs of w + k - 1 = 8 tokens. */
    public const DEFAULT_W = 4;

    /** 15 hex digits = 60 bits, always positive and fits a signed PostgreSQL bigint. */
    private const HASH_HEX_DIGITS = 15;

    /**
     * @param  list<array{0: string, 1: int, 2: int}|string>  $tokens  tokens from TextNormalizer (or plain strings)
     * @return list<array{0: int, 1: int}> fingerprints as [hash, position]; position = index of the k-gram's first token
     */
    public function fingerprint(array $tokens, int $k = self::DEFAULT_K, int $w = self::DEFAULT_W): array
    {
        return $this->winnow($this->kgramHashes($tokens, $k), $w);
    }

    /**
     * Hash of every k-gram, in order: hashes[i] covers tokens i .. i+k-1.
     *
     * @param  list<array{0: string, 1: int, 2: int}|string>  $tokens
     * @return list<int>
     */
    public function kgramHashes(array $tokens, int $k = self::DEFAULT_K): array
    {
        if ($k < 1) {
            throw new InvalidArgumentException('k must be at least 1.');
        }

        $values = array_map(static fn ($token) => is_array($token) ? $token[0] : $token, $tokens);
        $hashes = [];
        for ($i = 0, $last = count($values) - $k; $i <= $last; $i++) {
            $hashes[] = self::hashKgram(array_slice($values, $i, $k));
        }

        return $hashes;
    }

    /** @param  list<string>  $kgram */
    public static function hashKgram(array $kgram): int
    {
        return intval(substr(md5(implode(' ', $kgram)), 0, self::HASH_HEX_DIGITS), 16);
    }

    /**
     * Robust winnowing: in every window of w consecutive hashes select the minimum
     * (the RIGHTMOST one if there is a tie) and record it only when the selection changes.
     * A document with fewer than w hashes is treated as one short window.
     *
     * @param  list<int>  $hashes
     * @return list<array{0: int, 1: int}>
     */
    public function winnow(array $hashes, int $w = self::DEFAULT_W): array
    {
        if ($w < 1) {
            throw new InvalidArgumentException('w must be at least 1.');
        }

        $count = count($hashes);
        if ($count === 0) {
            return [];
        }

        $window = min($w, $count);
        $minIndex = $this->rightmostMinimum($hashes, 0, $window - 1);
        $fingerprints = [[$hashes[$minIndex], $minIndex]];

        for ($right = $window; $right < $count; $right++) {
            $left = $right - $window + 1;

            if ($minIndex < $left) {
                // The previous minimum slid out of the window: rescan the (small) window.
                $minIndex = $this->rightmostMinimum($hashes, $left, $right);
                $fingerprints[] = [$hashes[$minIndex], $minIndex];
            } elseif ($hashes[$right] <= $hashes[$minIndex]) {
                // The new hash is a new (rightmost) minimum.
                $minIndex = $right;
                $fingerprints[] = [$hashes[$minIndex], $minIndex];
            }
        }

        return $fingerprints;
    }

    /** @param  list<int>  $hashes */
    private function rightmostMinimum(array $hashes, int $from, int $to): int
    {
        $best = $to;
        for ($i = $to - 1; $i >= $from; $i--) {
            if ($hashes[$i] < $hashes[$best]) {
                $best = $i;
            }
        }

        return $best;
    }
}
