<?php

namespace App\Services;

use App\Enums\DocumentSource;
use App\Enums\DocumentStatus;
use App\Jobs\ProcessReferenceDocument;
use App\Models\Course;
use App\Models\Document;
use App\Models\ReferenceDocument;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Known sources (past solutions, articles) a teacher wants submissions checked against.
 * The file is kept on the private disk; its text goes into the comparison corpus as a `reference` document.
 */
class ReferenceDocumentService
{
    public const DISK = 'local';

    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @return Collection<int, ReferenceDocument>
     */
    public function list(Course $course): Collection
    {
        return $course->referenceDocuments()
            ->with(['document', 'assignment:id,title', 'uploader:id,name'])
            ->latest()
            ->get();
    }

    /**
     * @param  array{title?: ?string, assignment_id?: ?int}  $data
     */
    public function upload(Course $course, UploadedFile $file, array $data, User $uploader): ReferenceDocument
    {
        $extension = Str::lower($file->getClientOriginalExtension());
        $path = $file->storeAs("references/{$course->id}", Str::random(32).'.'.$extension, self::DISK);
        $originalName = Str::limit($file->getClientOriginalName(), 250, '');

        $reference = DB::transaction(function () use ($course, $data, $path, $originalName, $uploader) {
            $document = Document::create([
                'course_id' => $course->id,
                'source' => DocumentSource::Reference,
                'assignment_id' => $data['assignment_id'] ?? null,
                'status' => DocumentStatus::Pending,
            ]);

            return $course->referenceDocuments()->create([
                'assignment_id' => $data['assignment_id'] ?? null,
                'title' => $data['title'] ?? pathinfo($originalName, PATHINFO_FILENAME),
                'original_name' => $originalName,
                'path' => $path,
                'document_id' => $document->id,
                'uploaded_by' => $uploader->id,
            ]);
        });

        ProcessReferenceDocument::dispatch($reference);

        $this->audit->log('reference.uploaded', $reference, [
            'course_id' => $course->id,
            'name' => $originalName,
        ]);

        return $reference->load(['document', 'assignment:id,title', 'uploader:id,name']);
    }

    /**
     * Removes the file and its corpus document (fingerprints and matches against it cascade).
     */
    public function delete(ReferenceDocument $reference): void
    {
        DB::transaction(function () use ($reference) {
            $document = $reference->document()->first();
            $reference->delete();
            $document?->delete();
        });

        Storage::disk(self::DISK)->delete($reference->path);

        $this->audit->log('reference.deleted', $reference, [
            'course_id' => $reference->course_id,
            'name' => $reference->original_name,
        ]);
    }
}
