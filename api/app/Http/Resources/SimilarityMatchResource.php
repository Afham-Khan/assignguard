<?php

namespace App\Http\Resources;

use App\Models\SimilarityMatch;
use App\Models\Submission;
use App\Services\Similarity\SimilarityEngine;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin SimilarityMatch */
class SimilarityMatchResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'assignment_id' => $this->assignment_id,
            'score' => (float) $this->score,
            'a_coverage' => (float) $this->a_coverage,
            'b_coverage' => (float) $this->b_coverage,
            'shared_fingerprints' => $this->shared_fingerprints,
            'band' => $this->when($this->relationLoaded('assignment'), fn () => app(SimilarityEngine::class)->band((float) $this->score, $this->assignment->similarity_threshold)),
            'is_reference' => $this->isAgainstReference(),
            'reference' => $this->when($this->isAgainstReference() && $this->relationLoaded('documentA'), fn () => $this->reference()),
            'assignment' => $this->whenLoaded('assignment', fn () => [
                'id' => $this->assignment->id,
                'title' => $this->assignment->title,
                'similarity_threshold' => $this->assignment->similarity_threshold,
                'course' => $this->assignment->relationLoaded('course') ? $this->assignment->course->only(['id', 'code', 'title']) : null,
            ]),
            'submission_a' => $this->whenLoaded('submissionA', fn () => $this->side($this->submissionA)),
            'submission_b' => $this->whenLoaded('submissionB', fn () => $this->side($this->submissionB)),
            'passages' => $this->when(array_key_exists('passages', $this->resource->getAttributes()), fn () => $this->passages ?? []),
            'review_status' => $this->review_status,
            'review_note' => $this->review_note,
            'reviewer' => $this->whenLoaded('reviewer', fn () => $this->reviewer ? [
                'id' => $this->reviewer->id,
                'name' => $this->reviewer->name,
            ] : null),
            'reviewed_at' => $this->reviewed_at?->toIso8601ZuluString(),
            'created_at' => $this->created_at?->toIso8601ZuluString(),
        ];
    }

    /** @return array{id: int, title: string}|null */
    private function reference(): ?array
    {
        $document = $this->submission_a_id === null ? $this->documentA : $this->documentB;
        $reference = $document?->relationLoaded('referenceDocument') ? $document->referenceDocument : null;

        return $reference ? ['id' => $reference->id, 'title' => $reference->title] : null;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function side(?Submission $submission): ?array
    {
        if ($submission === null) {
            return null;
        }

        return [
            'id' => $submission->id,
            'student' => $submission->relationLoaded('student') ? [
                'id' => $submission->student->id,
                'name' => $submission->student->name,
                'student_no' => $submission->student->student_no,
            ] : null,
            'similarity_score' => $submission->similarity_score !== null ? (float) $submission->similarity_score : null,
        ];
    }
}
