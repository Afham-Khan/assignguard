<?php

namespace App\Services\Extraction;

use Normalizer;
use Smalot\PdfParser\Config;
use Smalot\PdfParser\Parser;
use Throwable;
use ZipArchive;

/**
 * Turns an uploaded file into clean UTF-8 plain text.
 *
 * Caps (stated openly in docs/SIMILARITY.md):
 *  - text is cut at MAX_CHARS characters (~200 pages of prose),
 *  - plain-text files are read up to MAX_READ_BYTES,
 *  - a DOCX whose document.xml is larger than MAX_DOCX_XML_BYTES is rejected (zip-bomb guard),
 *  - fewer than MIN_WORDS words is reported as `empty` (too short to compare fairly).
 */
class TextExtractor
{
    public const MAX_CHARS = 400_000;

    public const MIN_WORDS = 30;

    public const MAX_READ_BYTES = 8 * 1024 * 1024;

    public const MAX_DOCX_XML_BYTES = 50 * 1024 * 1024;

    public const PLAIN_TEXT_EXTENSIONS = ['txt', 'md'];

    public const CODE_EXTENSIONS = ['py', 'java', 'c', 'cpp', 'h', 'js', 'jsx', 'ts', 'php', 'html', 'css', 'sql', 'json'];

    /** @return list<string> */
    public static function supportedExtensions(): array
    {
        return ['pdf', 'docx', ...self::PLAIN_TEXT_EXTENSIONS, ...self::CODE_EXTENSIONS];
    }

    /** Which tokenizer mode suits this file type: 'code' or 'text'. */
    public static function kindFor(string $extension): string
    {
        return in_array(self::cleanExtension($extension), self::CODE_EXTENSIONS, true) ? 'code' : 'text';
    }

    public function extract(string $absolutePath, string $extension): ExtractionResult
    {
        $extension = self::cleanExtension($extension);

        if (! in_array($extension, self::supportedExtensions(), true)) {
            return ExtractionResult::failed("Unsupported file type \".{$extension}\".");
        }

        if (! is_file($absolutePath) || ! is_readable($absolutePath)) {
            return ExtractionResult::failed('The uploaded file could not be found on the server.');
        }

        try {
            $raw = match ($extension) {
                'pdf' => $this->readPdf($absolutePath),
                'docx' => $this->readDocx($absolutePath),
                default => $this->readPlainFile($absolutePath),
            };
        } catch (ExtractionException $e) {
            return ExtractionResult::failed($e->getMessage());
        } catch (Throwable $e) {
            return ExtractionResult::failed('The file could not be read: '.$e->getMessage());
        }

        return $this->finish($raw, $extension);
    }

    /** Clean already-available text (e.g. a teacher's starter text) the same way as a file. */
    public function fromString(string $raw): ExtractionResult
    {
        return $this->finish($raw, 'txt');
    }

    public static function countWords(string $text): int
    {
        return preg_match_all('/[\p{L}\p{N}_]+/u', $text);
    }

    private function finish(string $raw, string $extension): ExtractionResult
    {
        $text = self::normaliseText($raw);
        $truncated = mb_strlen($text, 'UTF-8') > self::MAX_CHARS;
        if ($truncated) {
            $text = mb_substr($text, 0, self::MAX_CHARS, 'UTF-8');
        }

        $words = self::countWords($text);

        if ($words === 0) {
            $hint = $extension === 'pdf'
                ? 'No selectable text was found. Scanned PDFs (images of pages) are not supported; upload a text-based PDF or a DOCX.'
                : 'The file contains no readable text.';

            return new ExtractionResult($text, 0, ExtractionResult::EMPTY, $hint, $truncated);
        }

        if ($words < self::MIN_WORDS) {
            return new ExtractionResult($text, $words, ExtractionResult::EMPTY,
                'Only '.$words.' words were found; at least '.self::MIN_WORDS.' are needed for a similarity check.', $truncated);
        }

        return new ExtractionResult($text, $words, ExtractionResult::READY, null, $truncated);
    }

    private function readPdf(string $path): string
    {
        $config = new Config;
        $config->setRetainImageContent(false);

        try {
            return (new Parser([], $config))->parseFile($path)->getText();
        } catch (Throwable $e) {
            $message = $e->getMessage();
            if (stripos($message, 'secured') !== false || stripos($message, 'encrypt') !== false) {
                throw new ExtractionException('This PDF is password-protected or encrypted. Upload an unlocked copy.');
            }
            throw new ExtractionException('This PDF could not be read ('.$message.'). Try re-exporting it or upload a DOCX.');
        }
    }

    private function readDocx(string $path): string
    {
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::RDONLY) !== true) {
            throw new ExtractionException('This DOCX file is damaged or is not a real Word document.');
        }

        try {
            $stat = $zip->statName('word/document.xml');
            if ($stat === false) {
                throw new ExtractionException('This DOCX file has no document body (word/document.xml is missing).');
            }
            if ($stat['size'] > self::MAX_DOCX_XML_BYTES) {
                throw new ExtractionException('This DOCX file is too large to process.');
            }
            $xml = (string) $zip->getFromName('word/document.xml');
        } finally {
            $zip->close();
        }

        return self::docxXmlToText($xml);
    }

    /** Word XML -> text: paragraphs become line breaks, tabs/breaks are kept, tags removed, entities decoded. */
    public static function docxXmlToText(string $xml): string
    {
        $xml = preg_replace(['/<w:tab\b[^>]*\/>/', '/<w:(?:br|cr)\b[^>]*\/>/', '/<\/w:p>/'], ["\t", "\n", "\n"], $xml);
        $text = preg_replace('/<[^>]+>/', '', $xml);

        return html_entity_decode($text, ENT_QUOTES | ENT_XML1, 'UTF-8');
    }

    private function readPlainFile(string $path): string
    {
        $raw = file_get_contents($path, false, null, 0, self::MAX_READ_BYTES);
        if ($raw === false) {
            throw new ExtractionException('The file could not be read.');
        }

        return $raw;
    }

    /** Any input bytes -> UTF-8, no null/control bytes, \n line endings, NFC form, trimmed. */
    public static function normaliseText(string $raw): string
    {
        if (str_starts_with($raw, "\xEF\xBB\xBF")) {
            $raw = substr($raw, 3);
        } elseif (str_starts_with($raw, "\xFF\xFE")) {
            $raw = mb_convert_encoding(substr($raw, 2), 'UTF-8', 'UTF-16LE');
        } elseif (str_starts_with($raw, "\xFE\xFF")) {
            $raw = mb_convert_encoding(substr($raw, 2), 'UTF-8', 'UTF-16BE');
        }

        $raw = str_replace("\0", '', $raw);

        if (! mb_check_encoding($raw, 'UTF-8')) {
            $raw = self::repairEncoding($raw);
        }

        $text = str_replace(["\r\n", "\r"], "\n", $raw);
        $text = preg_replace('/[\x{01}-\x{08}\x{0B}\x{0C}\x{0E}-\x{1F}\x{7F}]/u', '', $text);
        $text = preg_replace('/[ \t]+\n/', "\n", $text);
        $text = preg_replace('/\n{3,}/', "\n\n", $text);

        if (class_exists(Normalizer::class)) {
            $text = Normalizer::normalize($text, Normalizer::FORM_C) ?: $text;
        }

        return trim($text);
    }

    /**
     * UTF-8 cut mid-character by the read cap only needs its last bytes dropped;
     * anything else is treated as a legacy Windows-1252 file.
     */
    private static function repairEncoding(string $raw): string
    {
        for ($drop = 1; $drop <= 3; $drop++) {
            $candidate = substr($raw, 0, -$drop);
            if (mb_check_encoding($candidate, 'UTF-8')) {
                return $candidate;
            }
        }

        return mb_convert_encoding($raw, 'UTF-8', 'Windows-1252');
    }

    private static function cleanExtension(string $extension): string
    {
        return strtolower(ltrim(trim($extension), '.'));
    }
}
