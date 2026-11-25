<?php

namespace Tests\Unit\Similarity;

use App\Services\Similarity\TextNormalizer;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

class TextNormalizerTest extends TestCase
{
    private TextNormalizer $normalizer;

    protected function setUp(): void
    {
        $this->normalizer = new TextNormalizer;
    }

    public function test_text_tokens_are_lowercase_words_without_punctuation(): void
    {
        $tokens = $this->normalizer->tokenize('Hello, WORLD!  It\'s 2026 -- testing...');

        $this->assertSame(['hello', 'world', 'it', 's', '2026', 'testing'], array_column($tokens, 0));
    }

    public function test_text_offsets_point_back_to_the_original_characters(): void
    {
        $text = "Café — naïve Ünïcode, 東京 and emoji 🙂 words.\nNext line";
        $tokens = $this->normalizer->tokenize($text);

        $this->assertSame(['café', 'naïve', 'ünïcode', '東京', 'and', 'emoji', 'words', 'next', 'line'], array_column($tokens, 0));
        foreach ($tokens as [$value, $start, $end]) {
            $this->assertSame($value, mb_strtolower(mb_substr($text, $start, $end - $start)));
        }
    }

    public function test_code_strips_comments_and_replaces_literals(): void
    {
        $code = "// header comment\nint total = 42; /* block\ncomment */ String s = \"hi // there\"; # hash";
        $tokens = $this->normalizer->tokenize($code, 'code');

        $this->assertSame(['int', 'total', '=', 'N', ';', 'string', 's', '=', 'S', ';'], array_column($tokens, 0));
    }

    public function test_code_offsets_stay_correct_after_skipped_comments(): void
    {
        $code = "/* résumé – ünïcode comment */\nfunction añadir(a, b) { return a + b; } <!-- html -->\nconst msg = 'olé';";
        $tokens = $this->normalizer->tokenize($code, 'code', 'js');

        foreach ($tokens as [$value, $start, $end]) {
            $original = mb_substr($code, $start, $end - $start);
            $expected = match ($value) {
                'S' => "'olé'",
                default => $value,
            };
            $this->assertSame($expected, mb_strtolower($original));
        }
        $this->assertContains('añadir', array_column($tokens, 0));
        $this->assertNotContains('comment', array_column($tokens, 0));
        $this->assertNotContains('html', array_column($tokens, 0));
    }

    public function test_multi_character_operators_are_single_tokens(): void
    {
        $tokens = $this->normalizer->tokenize('if (a === b && c >= 0x1F) { i++; }', 'code', 'js');

        $this->assertSame(['if', '(', 'a', '===', 'b', '&&', 'c', '>=', 'N', ')', '{', 'i', '++', ';', '}'], array_column($tokens, 0));
    }

    public function test_python_floor_division_is_not_a_comment_and_hash_is(): void
    {
        $tokens = $this->normalizer->tokenize("mid = (lo + hi) // 2  # middle\nprint(mid)", 'code', 'py');

        $this->assertSame(['mid', '=', '(', 'lo', '+', 'hi', ')', '/', '/', 'N', 'print', '(', 'mid', ')'], array_column($tokens, 0));
    }

    public function test_python_docstrings_become_string_placeholders(): void
    {
        $tokens = $this->normalizer->tokenize("def f():\n    \"\"\"Long\n    docstring\"\"\"\n    return 1", 'code', 'py');

        $this->assertSame(['def', 'f', '(', ')', ':', 'S', 'return', 'N'], array_column($tokens, 0));
    }

    public function test_c_preprocessor_lines_are_kept_as_code(): void
    {
        $tokens = $this->normalizer->tokenize("#include <stdio.h>\nint main() { return 0; }", 'code', 'c');

        $this->assertSame('#', $tokens[0][0]);
        $this->assertSame('include', $tokens[1][0]);
    }

    public function test_unknown_kind_is_rejected(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->normalizer->tokenize('x', 'poetry');
    }

    public function test_empty_text_has_no_tokens(): void
    {
        $this->assertSame([], $this->normalizer->tokenize(''));
        $this->assertSame([], $this->normalizer->tokenize("  \n\t ", 'code'));
    }
}
