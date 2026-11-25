<?php

namespace App\Services\Similarity;

use App\Enums\DocumentStatus;
use App\Models\Document;
use App\Services\Extraction\ExtractionResult;
use App\Services\Extraction\TextExtractor;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * Turns a stored file into a searchable corpus entry: extract text into documents.text, then store its
 * winnowed fingerprints. Everything here is the document's own derived data, so re-running it is safe.
 */
class DocumentIndexer
{
    public const DISK = 'local';

    public const INSERT_CHUNK = 1000;

    public function __construct(
        private readonly TextExtractor $extractor,
        private readonly SimilarityEngine $engine,
    ) {}

    /**
     * @param  string  $kind  TextNormalizer::KIND_TEXT|KIND_CODE (from the assignment, so both sides of a pair tokenize alike)
     */
    public function index(Document $document, string $storedPath, string $originalName, string $kind): ExtractionResult
    {
        $extension = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
        $result = $this->extract($storedPath, $extension);

        DB::transaction(function () use ($document, $result, $kind, $extension) {
            $document->fill([
                'text' => $result->text === '' ? null : $result->text,
                'word_count' => $result->wordCount,
                'status' => DocumentStatus::from($result->status),
                'error' => $result->error,
            ]);

            $count = $result->isReady() ? $this->storeFingerprints($document, $result->text, $kind, $extension) : $this->clearFingerprints($document);
            $document->fingerprint_count = $count;
            $document->save();
        });

        return $result;
    }

    /** Replace the document's fingerprints (bulk insert in chunks). Caller wraps it in a transaction. */
    public function storeFingerprints(Document $document, string $text, string $kind, string $language): int
    {
        $this->clearFingerprints($document);

        $fingerprints = $this->engine->analyse($text, $kind, $language)->fingerprints;
        $rows = array_map(fn (array $fp) => ['document_id' => $document->id, 'hash' => $fp[0], 'position' => $fp[1]], $fingerprints);

        foreach (array_chunk($rows, self::INSERT_CHUNK) as $chunk) {
            DB::table('fingerprints')->insert($chunk);
        }

        return count($rows);
    }

    private function clearFingerprints(Document $document): int
    {
        DB::table('fingerprints')->where('document_id', $document->id)->delete();

        return 0;
    }

    /**
     * The extractor needs a real file path. The local disk gives one directly; a cloud disk (S3 in production)
     * is streamed into a temporary file first.
     */
    private function extract(string $storedPath, string $extension): ExtractionResult
    {
        $disk = Storage::disk(self::DISK);

        if (! $disk->exists($storedPath)) {
            return ExtractionResult::failed('The uploaded file could not be found in storage.');
        }

        $isLocal = config('filesystems.disks.'.self::DISK.'.driver') === 'local';
        $path = $isLocal ? $disk->path($storedPath) : $this->copyToTemp($disk->readStream($storedPath));

        try {
            return $this->extractor->extract($path, $extension);
        } catch (Throwable $e) {
            report($e);

            return ExtractionResult::failed('The file could not be read.');
        } finally {
            if (! $isLocal) {
                @unlink($path);
            }
        }
    }

    /** @param  resource  $stream */
    private function copyToTemp($stream): string
    {
        $path = tempnam(sys_get_temp_dir(), 'ag-doc-');
        $target = fopen($path, 'wb');
        stream_copy_to_stream($stream, $target);
        fclose($target);
        fclose($stream);

        return $path;
    }
}
