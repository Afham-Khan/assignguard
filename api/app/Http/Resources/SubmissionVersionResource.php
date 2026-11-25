<?php

namespace App\Http\Resources;

use App\Models\SubmissionVersion;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin SubmissionVersion */
class SubmissionVersionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'submission_id' => $this->submission_id,
            'version_no' => $this->version_no,
            'original_name' => $this->original_name,
            'extension' => $this->extension(),
            'mime' => $this->mime,
            'size' => $this->size,
            'sha256' => $this->sha256,
            'receipt_code' => $this->receipt_code,
            'note' => $this->note,
            'submitted_at' => $this->submitted_at?->toIso8601ZuluString(),
        ];
    }
}
