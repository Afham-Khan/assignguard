<?php

namespace Tests\Unit\Similarity;

use App\Services\Similarity\Winnowing;
use PHPUnit\Framework\TestCase;

class WinnowingTest extends TestCase
{
    private Winnowing $winnowing;

    protected function setUp(): void
    {
        $this->winnowing = new Winnowing;
    }

    public function test_matches_the_worked_example_in_the_paper(): void
    {
        // Schleimer et al. 2003, Figure 2: hashes of the 5-grams of "adorunrunrunadorunrun", window w = 4.
        $hashes = [77, 74, 42, 17, 98, 50, 17, 98, 8, 88, 67, 39, 77, 74, 42, 17, 98];

        $this->assertSame([[17, 3], [17, 6], [8, 8], [39, 11], [17, 15]], $this->winnowing->winnow($hashes, 4));
    }

    public function test_ties_select_the_rightmost_minimum(): void
    {
        $this->assertSame([[1, 2], [1, 3]], $this->winnowing->winnow([5, 1, 1, 1], 3));
    }

    public function test_hash_is_a_positive_60_bit_integer_from_md5(): void
    {
        $hash = Winnowing::hashKgram(['the', 'quick', 'brown', 'fox', 'jumps']);

        $this->assertSame(intval(substr(md5('the quick brown fox jumps'), 0, 15), 16), $hash);
        $this->assertGreaterThanOrEqual(0, $hash);
        $this->assertLessThan(2 ** 60, $hash);
    }

    public function test_positions_are_token_indexes_of_the_kgram_start(): void
    {
        $tokens = explode(' ', 'a b c d e f g h i j k l m n o p');
        $hashes = $this->winnowing->kgramHashes($tokens, 5);

        $this->assertCount(12, $hashes);
        foreach ($this->winnowing->fingerprint($tokens, 5, 4) as [$hash, $position]) {
            $this->assertSame(Winnowing::hashKgram(array_slice($tokens, $position, 5)), $hash);
        }
    }

    public function test_every_window_contains_a_selected_fingerprint(): void
    {
        mt_srand(7);
        $tokens = array_map(static fn () => 'w'.mt_rand(1, 50), range(1, 400));
        $positions = array_column($this->winnowing->fingerprint($tokens, 5, 4), 1);
        $selected = array_flip($positions);

        for ($start = 0; $start + 4 <= count($tokens) - 5 + 1; $start++) {
            $hit = isset($selected[$start]) || isset($selected[$start + 1]) || isset($selected[$start + 2]) || isset($selected[$start + 3]);
            $this->assertTrue($hit, "Window starting at {$start} has no fingerprint");
        }
        $this->assertLessThan(count($tokens) * 0.6, count($positions), 'Winnowing should keep only a fraction of hashes');
    }

    public function test_any_shared_run_of_w_plus_k_minus_1_tokens_is_detected(): void
    {
        mt_srand(2026);
        $k = Winnowing::DEFAULT_K;
        $w = Winnowing::DEFAULT_W;
        $runLength = $w + $k - 1;

        for ($trial = 0; $trial < 300; $trial++) {
            $run = array_map(static fn () => 'shared'.mt_rand(), range(1, $runLength));
            $a = [...$this->noise('a', mt_rand(0, 40)), ...$run, ...$this->noise('a', mt_rand(0, 40))];
            $b = [...$this->noise('b', mt_rand(0, 40)), ...$run, ...$this->noise('b', mt_rand(0, 40))];

            $hashesA = array_column($this->winnowing->fingerprint($a, $k, $w), 0);
            $hashesB = array_column($this->winnowing->fingerprint($b, $k, $w), 0);

            $this->assertNotEmpty(array_intersect($hashesA, $hashesB), "Trial {$trial}: shared run of {$runLength} tokens was missed");
        }
    }

    public function test_documents_shorter_than_k_have_no_fingerprints(): void
    {
        $this->assertSame([], $this->winnowing->fingerprint(['only', 'four', 'tokens', 'here']));
        $this->assertSame([], $this->winnowing->fingerprint([]));
    }

    public function test_documents_shorter_than_one_window_get_one_fingerprint(): void
    {
        $tokens = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'];   // 3 k-grams < w = 4

        $fingerprints = $this->winnowing->fingerprint($tokens);
        $hashes = $this->winnowing->kgramHashes($tokens);

        $this->assertCount(1, $fingerprints);
        $this->assertSame(min($hashes), $fingerprints[0][0]);
    }

    public function test_parameters_are_configurable(): void
    {
        $tokens = explode(' ', 'a b c d e f g h i j');

        $this->assertCount(8, $this->winnowing->kgramHashes($tokens, 3));
        $this->assertCount(10, $this->winnowing->fingerprint($tokens, 1, 1));
    }

    /** @return list<string> */
    private function noise(string $prefix, int $length): array
    {
        return array_map(static fn () => $prefix.mt_rand(), array_fill(0, $length, null));
    }
}
