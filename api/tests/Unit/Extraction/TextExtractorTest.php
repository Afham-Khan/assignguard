<?php

namespace Tests\Unit\Extraction;

use App\Services\Extraction\ExtractionResult;
use App\Services\Extraction\TextExtractor;
use PHPUnit\Framework\TestCase;
use ZipArchive;

class TextExtractorTest extends TestCase
{
    private const FIXTURES = __DIR__.'/../../fixtures/similarity/';

    private TextExtractor $extractor;

    private string $dir;

    protected function setUp(): void
    {
        $this->extractor = new TextExtractor;
        $this->dir = sys_get_temp_dir().DIRECTORY_SEPARATOR.'assignguard-extract-'.bin2hex(random_bytes(4));
        mkdir($this->dir);
    }

    protected function tearDown(): void
    {
        foreach (glob($this->dir.DIRECTORY_SEPARATOR.'*') as $file) {
            unlink($file);
        }
        rmdir($this->dir);
    }

    public function test_txt_fixture_is_ready_with_word_count(): void
    {
        $result = $this->extractor->extract(self::FIXTURES.'ai_testing/essay_01_source_of_02.txt', 'txt');

        $this->assertSame(ExtractionResult::READY, $result->status);
        $this->assertNull($result->error);
        $this->assertGreaterThan(300, $result->wordCount);
        $this->assertStringStartsWith('Software testing has always been', $result->text);
    }

    public function test_code_file_is_read_as_is(): void
    {
        $result = $this->extractor->extract(self::FIXTURES.'code/code_01_bubble_sort_source_of_02.py', '.PY');

        $this->assertTrue($result->isReady());
        $this->assertStringContainsString('def bubble_sort(marks):', $result->text);
        $this->assertSame('code', TextExtractor::kindFor('py'));
        $this->assertSame('text', TextExtractor::kindFor('docx'));
    }

    public function test_encoding_is_normalised_to_clean_utf8(): void
    {
        $words = str_repeat('word ', 40);
        $path = $this->write('legacy.txt', "\xEF\xBB\xBFCaf\xC3\xA9\r\nline\0two\x07\r\n\r\n\r\n\r\n".$words);

        $result = $this->extractor->extract($path, 'txt');

        $this->assertSame("Café\nlinetwo\n\n".trim($words), $result->text);
    }

    public function test_windows_1252_and_utf16_files_are_converted(): void
    {
        $words = str_repeat(' word', 40);
        $legacy = $this->extractor->extract($this->write('a.txt', "na\xEFve r\xE9sum\xE9".$words), 'txt');
        $utf16 = $this->extractor->extract($this->write('b.md', "\xFF\xFE".mb_convert_encoding('naïve résumé'.$words, 'UTF-16LE', 'UTF-8')), 'md');

        $this->assertStringStartsWith('naïve résumé word', $legacy->text);
        $this->assertStringStartsWith('naïve résumé word', $utf16->text);
    }

    public function test_short_text_is_empty_with_reason(): void
    {
        $result = $this->extractor->extract($this->write('short.txt', 'Only a handful of words here.'), 'txt');

        $this->assertSame(ExtractionResult::EMPTY, $result->status);
        $this->assertSame(6, $result->wordCount);
        $this->assertStringContainsString('at least 30', $result->error);
    }

    public function test_unsupported_and_missing_files_fail(): void
    {
        $unsupported = $this->extractor->extract($this->write('virus.exe', 'MZ'), 'exe');
        $missing = $this->extractor->extract($this->dir.'/nope.txt', 'txt');

        $this->assertSame(ExtractionResult::FAILED, $unsupported->status);
        $this->assertStringContainsString('Unsupported', $unsupported->error);
        $this->assertSame(ExtractionResult::FAILED, $missing->status);
    }

    public function test_long_text_is_capped(): void
    {
        $path = $this->write('long.txt', str_repeat('lorem ipsum dolor sit amet ', 20_000));

        $result = $this->extractor->extract($path, 'txt');

        $this->assertTrue($result->truncated);
        $this->assertSame(TextExtractor::MAX_CHARS, mb_strlen($result->text));
        $this->assertSame(ExtractionResult::READY, $result->status);
    }

    public function test_docx_paragraphs_tabs_and_entities_are_preserved(): void
    {
        $body = '<w:p><w:r><w:t>Testing &amp; quality: a &lt;short&gt; note</w:t></w:r></w:p>'
            .'<w:p><w:r><w:t xml:space="preserve">Split </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>run</w:t></w:r>'
            .'<w:r><w:tab/><w:t>after tab</w:t><w:br/><w:t>after break &#8211; &quot;quoted&quot;</w:t></w:r></w:p>'
            .'<w:p><w:r><w:t>'.trim(str_repeat('filler ', 30)).'</w:t></w:r></w:p>';
        $path = $this->docx('essay.docx', $body);

        $result = $this->extractor->extract($path, 'docx');

        $this->assertSame(ExtractionResult::READY, $result->status);
        $lines = explode("\n", $result->text);
        $this->assertSame('Testing & quality: a <short> note', $lines[0]);
        $this->assertSame("Split run\tafter tab", $lines[1]);
        $this->assertSame('after break – "quoted"', $lines[2]);
        $this->assertStringStartsWith('filler filler', $lines[3]);
    }

    public function test_broken_docx_files_fail_with_a_message(): void
    {
        $notZip = $this->extractor->extract($this->write('fake.docx', 'this is not a zip'), 'docx');

        $zipPath = $this->dir.'/nobody.docx';
        $zip = new ZipArchive;
        $zip->open($zipPath, ZipArchive::CREATE);
        $zip->addFromString('readme.txt', 'no word document here');
        $zip->close();
        $noBody = $this->extractor->extract($zipPath, 'docx');

        $this->assertSame(ExtractionResult::FAILED, $notZip->status);
        $this->assertStringContainsString('damaged', $notZip->error);
        $this->assertSame(ExtractionResult::FAILED, $noBody->status);
        $this->assertStringContainsString('word/document.xml', $noBody->error);
    }

    public function test_pdf_text_is_extracted(): void
    {
        $lines = [
            'Artificial intelligence is changing software testing in many ways.',
            'Generated unit tests save time but every test must still be reviewed.',
            'Self healing browser tests reduce false failures after layout changes.',
            'Teams should measure mutation scores instead of line coverage alone.',
        ];
        $path = $this->write('essay.pdf', $this->pdf($lines));

        $result = $this->extractor->extract($path, 'pdf');

        $this->assertSame(ExtractionResult::READY, $result->status, (string) $result->error);
        $this->assertStringContainsString('Generated unit tests save time', $result->text);
        $this->assertStringContainsString('mutation scores', $result->text);
        $this->assertGreaterThanOrEqual(40, $result->wordCount);
    }

    public function test_pdf_without_text_is_empty_like_a_scan(): void
    {
        $result = $this->extractor->extract($this->write('scan.pdf', $this->pdf([])), 'pdf');

        $this->assertSame(ExtractionResult::EMPTY, $result->status);
        $this->assertStringContainsString('Scanned PDFs', $result->error);
    }

    public function test_encrypted_pdf_fails_with_password_message(): void
    {
        $path = $this->write('locked.pdf', $this->pdf(['secret text'], encrypted: true));

        $result = $this->extractor->extract($path, 'pdf');

        $this->assertSame(ExtractionResult::FAILED, $result->status);
        $this->assertStringContainsString('password-protected', $result->error);
    }

    public function test_corrupt_pdf_fails(): void
    {
        $result = $this->extractor->extract($this->write('broken.pdf', 'not a pdf at all'), 'pdf');

        $this->assertSame(ExtractionResult::FAILED, $result->status);
        $this->assertNotEmpty($result->error);
    }

    private function write(string $name, string $contents): string
    {
        $path = $this->dir.DIRECTORY_SEPARATOR.$name;
        file_put_contents($path, $contents);

        return $path;
    }

    private function docx(string $name, string $bodyXml): string
    {
        $path = $this->dir.DIRECTORY_SEPARATOR.$name;
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::CREATE);
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
        $zip->addFromString('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'.$bodyXml.'</w:body></w:document>');
        $zip->close();

        return $path;
    }

    /**
     * A real, minimal PDF 1.4 file: one page, Helvetica, one text line per entry, correct xref table.
     *
     * @param  list<string>  $lines
     */
    private function pdf(array $lines, bool $encrypted = false): string
    {
        $stream = $lines === [] ? '' : 'BT /F1 11 Tf 14 TL 72 720 Td '
            .implode(' T* ', array_map(fn ($l) => '('.addcslashes($l, '()\\').') Tj', $lines)).' ET';

        $objects = [
            '<< /Type /Catalog /Pages 2 0 R >>',
            '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
            '<< /Length '.strlen($stream)." >>\nstream\n".$stream."\nendstream",
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        ];
        if ($encrypted) {
            $objects[] = '<< /Filter /Standard /V 1 /R 2 /O <00> /U <00> /P -44 >>';
        }

        $pdf = "%PDF-1.4\n";
        $offsets = [];
        foreach ($objects as $index => $body) {
            $offsets[] = strlen($pdf);
            $pdf .= ($index + 1)." 0 obj\n{$body}\nendobj\n";
        }

        $xrefAt = strlen($pdf);
        $pdf .= 'xref'."\n0 ".(count($objects) + 1)."\n0000000000 65535 f \n";
        foreach ($offsets as $offset) {
            $pdf .= sprintf("%010d 00000 n \n", $offset);
        }
        $encrypt = $encrypted ? ' /Encrypt '.count($objects).' 0 R /ID [<00> <00>]' : '';

        return $pdf.'trailer'."\n<< /Size ".(count($objects) + 1).' /Root 1 0 R'.$encrypt." >>\nstartxref\n{$xrefAt}\n%%EOF\n";
    }
}
