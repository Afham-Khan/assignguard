<?php

namespace App\Services\Similarity;

use InvalidArgumentException;

/**
 * Step 2-3 of the engine: normalise + tokenize.
 *
 * Every token is [value, charStart, charEnd]:
 *  - value     the normalised form that gets hashed ("Copied," -> "copied", "Hello" -> "S" in code),
 *  - charStart offset of its first character in the ORIGINAL text,
 *  - charEnd   offset just after its last character (exclusive).
 * Offsets count Unicode characters (code points), so mb_substr($text, $start, $end - $start)
 * returns exactly the original token. Nothing is deleted from the text before scanning:
 * comments are simply skipped, which is why offsets stay correct.
 */
class TextNormalizer
{
    public const KIND_TEXT = 'text';

    public const KIND_CODE = 'code';

    public const STRING_PLACEHOLDER = 'S';

    public const NUMBER_PLACEHOLDER = 'N';

    /** Words: runs of Unicode letters (with combining marks) and digits. Everything else is a separator. */
    private const TEXT_PATTERN = '/[\p{L}\p{M}\p{N}]+/u';

    /** Languages where "#" starts a comment and "//" or "/*" do not. */
    private const HASH_COMMENT_ONLY = ['py', 'rb', 'sh', 'r', 'yaml', 'yml'];

    /** Languages where "#" is code (preprocessor, CSS ids, JS private fields), not a comment. */
    private const NO_HASH_COMMENT = ['c', 'cpp', 'h', 'java', 'js', 'jsx', 'ts', 'css', 'json', 'html', 'sql'];

    /**
     * @param  string  $language  optional file extension; fine-tunes which comment styles exist
     *                            (e.g. "//" is floor division in Python). Empty = all styles.
     * @return list<array{0: string, 1: int, 2: int}>
     */
    public function tokenize(string $text, string $kind = self::KIND_TEXT, string $language = ''): array
    {
        return match ($kind) {
            self::KIND_TEXT => $this->tokenizeText($text),
            self::KIND_CODE => $this->tokenizeCode($text, strtolower(ltrim($language, '.'))),
            default => throw new InvalidArgumentException("Unknown kind \"{$kind}\"; use 'text' or 'code'."),
        };
    }

    /** @return list<array{0: string, 1: int, 2: int}> */
    private function tokenizeText(string $text): array
    {
        preg_match_all(self::TEXT_PATTERN, $text, $matches, PREG_OFFSET_CAPTURE);

        $offsets = new CharOffsetMap($text);
        $tokens = [];
        foreach ($matches[0] as [$word, $byteOffset]) {
            [$start, $end] = $offsets->charRange($byteOffset, $word);
            $tokens[] = [mb_strtolower($word, 'UTF-8'), $start, $end];
        }

        return $tokens;
    }

    /** @return list<array{0: string, 1: int, 2: int}> */
    private function tokenizeCode(string $text, string $language): array
    {
        preg_match_all($this->codePattern($language), $text, $matches, PREG_SET_ORDER | PREG_OFFSET_CAPTURE | PREG_UNMATCHED_AS_NULL);

        $offsets = new CharOffsetMap($text);
        $tokens = [];
        foreach ($matches as $match) {
            [$lexeme, $byteOffset] = $match[0];

            if ($match['comment'][0] !== null) {
                continue;
            }

            $value = match (true) {
                $match['string'][0] !== null => self::STRING_PLACEHOLDER,
                $match['number'][0] !== null => self::NUMBER_PLACEHOLDER,
                $match['word'][0] !== null => mb_strtolower($lexeme, 'UTF-8'),
                default => $lexeme,
            };

            [$start, $end] = $offsets->charRange($byteOffset, $lexeme);
            $tokens[] = [$value, $start, $end];
        }

        return $tokens;
    }

    /**
     * One left-to-right scan. At each position the first alternative that matches wins,
     * so a "//" inside a string is part of the string, and a quote inside a comment is comment.
     */
    private function codePattern(string $language): string
    {
        $comments = ['<!--.*?-->'];
        if (! in_array($language, self::HASH_COMMENT_ONLY, true)) {
            $comments[] = '\/\*.*?(?:\*\/|\z)';
            $comments[] = '\/\/[^\n]*';
        }
        if (! in_array($language, self::NO_HASH_COMMENT, true)) {
            $comments[] = '\#[^\n]*';
        }
        if ($language === 'sql') {
            $comments[] = '--[^\n]*';
        }

        $strings = [
            '"""(?:\\\\.|[^\\\\])*?"""',
            "'''(?:\\\\.|[^\\\\])*?'''",
            '"(?:\\\\.|[^"\\\\\n])*"',
            "'(?:\\\\.|[^'\\\\\n])*'",
            '`(?:\\\\.|[^`\\\\])*`',
        ];

        $number = '0[xX][0-9a-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?';
        $word = '[\p{L}_$][\p{L}\p{N}_$]*';
        $operator = '===|!==|\*\*=|<<=|>>=|<=>|\?\?=|==|!=|<=|>=|&&|\|\||\+\+|--|->|=>|::|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|<<|>>|\*\*|\?\?|\.\.\.|[^\s\p{L}\p{N}_$]';

        return '/(?<comment>'.implode('|', $comments).')'
            .'|(?<string>'.implode('|', $strings).')'
            .'|(?<number>'.$number.')'
            .'|(?<word>'.$word.')'
            .'|(?<op>'.$operator.')/su';
    }
}
