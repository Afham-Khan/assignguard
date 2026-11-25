<?php

namespace App\Http\Controllers\Api\V1\Submissions;

use App\Enums\DocumentStatus;
use App\Http\Controllers\Controller;
use App\Models\SubmissionVersion;
use App\Services\ReceiptService;
use App\Services\SubmissionService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class VersionController extends Controller
{
    public function download(SubmissionVersion $version): StreamedResponse
    {
        $this->authorize('download', $version->submission()->firstOrFail());

        $disk = Storage::disk(SubmissionService::DISK);
        abort_unless($disk->exists($version->path), 404);

        return $disk->download($version->path, $version->original_name);
    }

    /** Extracted text for the grading viewer (status pending until the background job has run). */
    public function text(SubmissionVersion $version): JsonResponse
    {
        $this->authorize('viewText', $version->submission()->firstOrFail());

        $document = $version->document()->first();

        return ApiResponse::ok([
            'version_id' => $version->id,
            'status' => $document?->status ?? DocumentStatus::Pending,
            'text' => $document?->text,
            'word_count' => $document?->word_count ?? 0,
            'error' => $document?->error,
        ]);
    }

    public function receipt(SubmissionVersion $version, ReceiptService $receipts): JsonResponse
    {
        $this->authorize('view', $version->submission()->firstOrFail());

        return ApiResponse::ok($receipts->receiptFor($version));
    }
}
