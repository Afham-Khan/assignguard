<?php

namespace Tests\Unit\Similarity;

use App\Services\Similarity\MatchResult;
use App\Services\Similarity\SimilarityEngine;
use PHPUnit\Framework\TestCase;

class SimilarityEngineTest extends TestCase
{
    private const FIXTURES = __DIR__.'/../../fixtures/similarity/';

    private SimilarityEngine $engine;

    protected function setUp(): void
    {
        $this->engine = new SimilarityEngine;
    }

    public function test_identical_documents_score_100_with_one_full_passage(): void
    {
        $text = $this->fixture('ai_testing/essay_01_source_of_02.txt');

        $result = $this->engine->compareTexts($text, $text);

        $this->assertSame(100.0, $result->score);
        $this->assertSame(100.0, $result->aCoverage);
        $this->assertSame(100.0, $result->bCoverage);
        $this->assertCount(1, $result->passages);
        $this->assertSame(rtrim(trim($text), '.'), $this->highlight($text, $result->passages[0]['a']));
    }

    public function test_unrelated_documents_score_about_zero(): void
    {
        $result = $this->engine->compareTexts(
            $this->fixture('ai_testing/essay_01_source_of_02.txt'),
            $this->fixture('other/unrelated_green_computing.txt'),
        );

        $this->assertLessThan(3, $result->score);
    }

    public function test_one_copied_paragraph_is_highlighted_exactly(): void
    {
        $source = $this->fixture('ai_testing/essay_01_source_of_02.txt');
        $copiedParagraph = $this->paragraphs($source)[2];
        $essayParagraphs = $this->paragraphs($this->fixture('ai_testing/essay_06_original_with_question_pasted.txt'));
        array_splice($essayParagraphs, 5, 0, [$copiedParagraph]);
        $essay = implode("\n\n", $essayParagraphs);

        $result = $this->engine->compareTexts($essay, $source);

        $expected = rtrim($copiedParagraph, '.');
        $hits = array_values(array_filter($result->passages, fn ($p) => $this->highlight($essay, $p['a']) === $expected));
        $this->assertCount(1, $hits, 'Exactly one passage should cover the copied paragraph');
        $this->assertSame($expected, $this->highlight($source, $hits[0]['b']));

        $paragraphStart = mb_strpos($essay, $copiedParagraph);
        $paragraphEnd = $paragraphStart + mb_strlen($copiedParagraph);
        $insideParagraph = array_filter($result->passages, fn ($p) => $p['a'][0] < $paragraphEnd && $p['a'][1] > $paragraphStart);
        $this->assertCount(1, $insideParagraph);
        $this->assertGreaterThan(15, $result->bCoverage);
    }

    public function test_reordered_paragraphs_are_still_detected(): void
    {
        $text = $this->fixture('ai_testing/essay_04_original_source_of_03.txt');
        $reordered = implode("\n\n", array_reverse($this->paragraphs($text)));

        $result = $this->engine->compareTexts($text, $reordered);

        $this->assertGreaterThan(85, $result->score);   // only k-grams that span a paragraph boundary are lost
        $this->assertGreaterThanOrEqual(count($this->paragraphs($text)), count($result->passages));
    }

    public function test_whitespace_case_and_punctuation_changes_do_not_hide_copying(): void
    {
        $text = $this->fixture('ai_testing/essay_01_source_of_02.txt');
        $disguised = strtoupper(str_replace([',', '.', "\n"], [' ;', ' !! ', "   \t "], $text));

        $result = $this->engine->compareTexts($text, $disguised);

        $this->assertSame(100.0, $result->score);
    }

    public function test_light_paraphrase_still_scores_high(): void
    {
        $result = $this->engine->compareTexts(
            $this->fixture('ai_testing/essay_01_source_of_02.txt'),
            $this->fixture('ai_testing/essay_02_paraphrased_copy_of_01.txt'),
        );

        $this->assertGreaterThan(60, $result->score);
    }

    public function test_starter_text_is_excluded_from_scoring(): void
    {
        $a = $this->fixture('ai_testing/essay_05_original_with_question_pasted.txt');
        $b = $this->fixture('ai_testing/essay_06_original_with_question_pasted.txt');
        $question = $this->fixture('ai_testing/question_starter.txt');

        $without = $this->engine->compareTexts($a, $b);
        $with = $this->engine->compareTexts($a, $b, 'text', $question);

        $this->assertGreaterThan(10, $without->score);
        $this->assertLessThan(2, $with->score);
        $this->assertSame([], $with->passages);
    }

    public function test_fixture_assignment_matches_only_the_expected_pairs(): void
    {
        $question = $this->fixture('ai_testing/question_starter.txt');
        $files = glob(self::FIXTURES.'ai_testing/essay_*.txt');
        $this->assertCount(6, $files);
        $expectedAbove = [
            'essay_01_source_of_02.txt|essay_02_paraphrased_copy_of_01.txt' => 60,
            'essay_03_copies_two_paragraphs_from_04.txt|essay_04_original_source_of_03.txt' => 25,
        ];

        foreach ($files as $i => $fileA) {
            foreach (array_slice($files, $i + 1) as $fileB) {
                $pair = basename($fileA).'|'.basename($fileB);
                $score = $this->engine->compareTexts(file_get_contents($fileA), file_get_contents($fileB), 'text', $question)->score;

                if (isset($expectedAbove[$pair])) {
                    $this->assertGreaterThan($expectedAbove[$pair], $score, $pair);
                } else {
                    $this->assertLessThan(5, $score, $pair);
                }
            }
        }
    }

    public function test_two_copied_paragraphs_are_found_as_two_passages(): void
    {
        $copier = $this->fixture('ai_testing/essay_03_copies_two_paragraphs_from_04.txt');
        $source = $this->fixture('ai_testing/essay_04_original_source_of_03.txt');

        $result = $this->engine->compareTexts($copier, $source);

        $highlighted = array_map(fn ($p) => $this->highlight($copier, $p['a']), $result->passages);
        $sourceParagraphs = $this->paragraphs($source);
        $this->assertContains(rtrim($sourceParagraphs[2], '.'), $highlighted);
        $this->assertContains(rtrim($sourceParagraphs[1], '.'), $highlighted);
    }

    public function test_code_with_renamed_strings_and_changed_comments_still_matches(): void
    {
        $original = <<<'JS'
        // compute the total price of the cart
        function cartTotal(items) {
            let total = 0;
            for (const item of items) {
                total += item.price * item.quantity;
            }
            console.log("Total is", total);
            return total;
        }
        JS;
        $copy = <<<'JS'
        /* my own solution */
        function cartTotal(items) {
            let total = 100;   // start value
            for (const item of items) {
                total += item.price * item.quantity;
            }
            console.log('Sum of cart =', total);
            return total;
        }
        JS;

        $result = $this->engine->compareTexts($original, $copy, 'code', null, 'js');

        $this->assertSame(100.0, $result->score);
    }

    public function test_code_fixtures_match_only_the_copied_pair(): void
    {
        $pairs = [
            ['code_01_bubble_sort_source_of_02.py', 'code_02_bubble_sort_renamed_copy_of_01.py', true],
            ['code_01_bubble_sort_source_of_02.py', 'code_03_binary_search_original.py', false],
            ['code_02_bubble_sort_renamed_copy_of_01.py', 'code_03_binary_search_original.py', false],
            ['code_01_bubble_sort_source_of_02.py', 'code_04_word_frequency_original.java', false],
            ['code_03_binary_search_original.py', 'code_04_word_frequency_original.java', false],
        ];

        foreach ($pairs as [$a, $b, $copied]) {
            $score = $this->engine->compareTexts($this->fixture("code/{$a}"), $this->fixture("code/{$b}"), 'code', null, pathinfo($a, PATHINFO_EXTENSION))->score;

            $copied
                ? $this->assertGreaterThan(50, $score, "{$a} vs {$b}")
                : $this->assertLessThan(10, $score, "{$a} vs {$b}");
        }
    }

    public function test_code_passages_point_at_the_copied_code(): void
    {
        $a = $this->fixture('code/code_01_bubble_sort_source_of_02.py');
        $b = $this->fixture('code/code_02_bubble_sort_renamed_copy_of_01.py');

        $result = $this->engine->compareTexts($a, $b, 'code', null, 'py');

        $highlightedA = implode("\n", array_map(fn ($p) => $this->highlight($a, $p['a']), $result->passages));
        $this->assertStringContainsString('items[j], items[j + 1] = items[j + 1], items[j]', $highlightedA);
    }

    public function test_short_and_empty_documents_do_not_break(): void
    {
        $this->assertSame(0.0, $this->engine->compareTexts('', '')->score);
        $this->assertSame(0.0, $this->engine->compareTexts('too short', 'too short')->score);
        $this->assertSame(100.0, $this->engine->compareTexts('one two three four five six', 'One, two; three four five six!')->score);
    }

    public function test_compare_accepts_stored_fingerprints_and_tokens(): void
    {
        $docA = $this->engine->analyse($this->fixture('ai_testing/essay_03_copies_two_paragraphs_from_04.txt'));
        $docB = $this->engine->analyse($this->fixture('ai_testing/essay_04_original_source_of_03.txt'));

        $result = $this->engine->compare($docA->fingerprints, $docB->fingerprints, $docA->tokens, $docB->tokens, $this->engine->k());

        $this->assertInstanceOf(MatchResult::class, $result);
        $this->assertSame(max($result->aCoverage, $result->bCoverage), $result->score);
        $this->assertSame(['score', 'a_coverage', 'b_coverage', 'shared_fingerprints', 'passages'], array_keys($result->toArray()));
    }

    public function test_passages_are_sorted_and_capped(): void
    {
        $a = [];
        $b = [];
        for ($block = 0; $block < 250; $block++) {
            $copied = implode(' ', array_map(fn ($i) => "c{$block}x{$i}", range(1, 10)));
            $a[] = $copied.' '.implode(' ', array_map(fn ($i) => "a{$block}n{$i}", range(1, 10)));
            $b[] = $copied.' '.implode(' ', array_map(fn ($i) => "b{$block}n{$i}", range(1, 10)));
        }

        $result = $this->engine->compareTexts(implode(' ', $a), implode(' ', $b));

        $this->assertCount(SimilarityEngine::MAX_PASSAGES, $result->passages);
        $starts = array_map(fn ($p) => $p['a'][0], $result->passages);
        $sorted = $starts;
        sort($sorted);
        $this->assertSame($sorted, $starts);
    }

    public function test_band_uses_low_watch_high(): void
    {
        $this->assertSame('low', $this->engine->band(10, 40));
        $this->assertSame('watch', $this->engine->band(25, 40));
        $this->assertSame('watch', $this->engine->band(39.9, 40));
        $this->assertSame('high', $this->engine->band(40, 40));
        $this->assertSame('high', $this->engine->band(22, 20));
    }

    public function test_twenty_page_documents_compare_in_milliseconds(): void
    {
        mt_srand(42);
        $vocabulary = preg_split('/\W+/', strtolower($this->fixture('ai_testing/essay_04_original_source_of_03.txt')), -1, PREG_SPLIT_NO_EMPTY);
        $randomText = fn (int $words) => implode(' ', array_map(fn () => $vocabulary[mt_rand(0, count($vocabulary) - 1)], range(1, $words)));

        $a = $randomText(10_000);
        $b = $randomText(7_000).' '.mb_substr($a, 0, 20_000).' '.$randomText(500);

        $docA = $this->engine->analyse($a);
        $docB = $this->engine->analyse($b);
        $started = hrtime(true);
        $result = $this->engine->compare($docA->fingerprints, $docB->fingerprints, $docA->tokens, $docB->tokens, $this->engine->k());
        $elapsedMs = (hrtime(true) - $started) / 1e6;

        $this->assertGreaterThan(15, $result->score);
        $this->assertLessThan(250, $elapsedMs, "compare() took {$elapsedMs} ms");
    }

    private function fixture(string $path): string
    {
        return file_get_contents(self::FIXTURES.$path);
    }

    /** @return list<string> */
    private function paragraphs(string $text): array
    {
        return array_values(array_filter(array_map('trim', preg_split('/\n\s*\n/', $text))));
    }

    /** @param  array{0: int, 1: int}  $range */
    private function highlight(string $text, array $range): string
    {
        return mb_substr($text, $range[0], $range[1] - $range[0]);
    }
}
