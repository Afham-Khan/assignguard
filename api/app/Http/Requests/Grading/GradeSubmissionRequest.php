<?php

namespace App\Http\Requests\Grading;

use App\Enums\FeedbackSource;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Shape only. Per-criterion maximums and "raw ≤ max_points" are checked in GradingService against the rubric. */
class GradeSubmissionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('grade', $this->route('submission'));
    }

    public function rules(): array
    {
        return [
            'scores' => ['sometimes', 'array', 'max:50'],
            'scores.*.criterion_id' => ['required', 'integer', 'distinct'],
            'scores.*.points' => ['required', 'numeric', 'min:0'],
            'scores.*.comment' => ['nullable', 'string', 'max:2000'],
            'raw_score' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'feedback' => ['nullable', 'string', 'max:10000'],
            'feedback_source' => ['sometimes', Rule::enum(FeedbackSource::class)],
        ];
    }
}
