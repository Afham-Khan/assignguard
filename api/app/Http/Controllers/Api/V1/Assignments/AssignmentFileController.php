<?php

namespace App\Http\Controllers\Api\V1\Assignments;

use App\Http\Controllers\Controller;
use App\Http\Requests\Assignments\UploadAssignmentFileRequest;
use App\Models\Assignment;
use App\Models\AssignmentFile;
use App\Services\AssignmentFileService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AssignmentFileController extends Controller
{
    public function __construct(private readonly AssignmentFileService $files) {}

    public function store(UploadAssignmentFileRequest $request, Assignment $assignment): JsonResponse
    {
        $file = $this->files->upload($assignment, $request->file('file'));

        return ApiResponse::created($file->only(['id', 'original_name', 'mime', 'size']), 'File attached.');
    }

    public function destroy(Assignment $assignment, AssignmentFile $file): JsonResponse
    {
        $this->authorize('manage', $assignment);

        $this->files->delete($file);

        return ApiResponse::message('File removed.');
    }

    public function download(AssignmentFile $file): StreamedResponse
    {
        $this->authorize('view', $file->assignment()->firstOrFail());

        return $this->files->download($file);
    }
}
