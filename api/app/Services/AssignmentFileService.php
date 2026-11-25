<?php

namespace App\Services;

use App\Exceptions\BusinessRuleException;
use App\Models\Assignment;
use App\Models\AssignmentFile;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Teacher handouts, stored on the private disk under assignments/{id}/ and only served through a policy-checked controller. */
class AssignmentFileService
{
    public const DISK = 'local';

    public const MAX_FILES = 10;

    public function __construct(private readonly AuditLogger $audit) {}

    public function upload(Assignment $assignment, UploadedFile $file): AssignmentFile
    {
        if ($assignment->files()->count() >= self::MAX_FILES) {
            throw new BusinessRuleException('too-many-files', 'An assignment can have at most '.self::MAX_FILES.' attached files.');
        }

        $extension = Str::lower($file->getClientOriginalExtension());
        $path = $file->storeAs("assignments/{$assignment->id}", Str::random(32).'.'.$extension, self::DISK);

        $record = $assignment->files()->create([
            'original_name' => Str::limit($file->getClientOriginalName(), 250, ''),
            'path' => $path,
            'mime' => $file->getMimeType() ?: 'application/octet-stream',
            'size' => $file->getSize(),
        ]);

        $this->audit->log('assignment.file_uploaded', $assignment, ['file_id' => $record->id, 'name' => $record->original_name]);

        return $record;
    }

    public function delete(AssignmentFile $file): void
    {
        $this->disk()->delete($file->path);
        $file->delete();

        $this->audit->log('assignment.file_deleted', $file->assignment()->first(), ['name' => $file->original_name]);
    }

    public function download(AssignmentFile $file): StreamedResponse
    {
        abort_unless($this->disk()->exists($file->path), 404);

        return $this->disk()->download($file->path, $file->original_name);
    }

    public function copyAll(Assignment $from, Assignment $to): void
    {
        foreach ($from->files()->get() as $file) {
            if (! $this->disk()->exists($file->path)) {
                continue;
            }

            $path = "assignments/{$to->id}/".Str::random(32).'.'.pathinfo($file->path, PATHINFO_EXTENSION);
            $this->disk()->copy($file->path, $path);
            $to->files()->create([...$file->only(['original_name', 'mime', 'size']), 'path' => $path]);
        }
    }

    public function deleteAll(Assignment $assignment): void
    {
        $this->disk()->deleteDirectory("assignments/{$assignment->id}");
        $assignment->files()->delete();
    }

    private function disk(): FilesystemAdapter
    {
        return Storage::disk(self::DISK);
    }
}
