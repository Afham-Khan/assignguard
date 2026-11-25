<?php

namespace App\Http\Resources;

use App\Models\ReferenceDocument;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin ReferenceDocument */
class ReferenceDocumentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'course_id' => $this->course_id,
            'assignment' => $this->whenLoaded('assignment', fn () => $this->assignment ? [
                'id' => $this->assignment->id,
                'title' => $this->assignment->title,
            ] : null),
            'title' => $this->title,
            'original_name' => $this->original_name,
            'extension' => strtolower(pathinfo($this->original_name, PATHINFO_EXTENSION)),
            'status' => $this->whenLoaded('document', fn () => $this->document?->status),
            'word_count' => $this->whenLoaded('document', fn () => $this->document?->word_count),
            'error' => $this->whenLoaded('document', fn () => $this->document?->error),
            'uploaded_by' => $this->whenLoaded('uploader', fn () => $this->uploader ? [
                'id' => $this->uploader->id,
                'name' => $this->uploader->name,
            ] : null),
            'created_at' => $this->created_at?->toIso8601ZuluString(),
        ];
    }
}
