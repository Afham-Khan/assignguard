<?php

namespace App\Http\Requests\Ai;

use Illuminate\Foundation\Http\FormRequest;

/** Rubric points are optional: the teacher can ask for a draft before saving the grade. */
class FeedbackDraftRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('grade', $this->route('submission'));
    }

    public function rules(): array
    {
        return [
            'scores' => ['sometimes', 'array', 'max:20'],
            'scores.*.criterion_id' => ['required', 'integer', 'distinct'],
            'scores.*.points' => ['required', 'numeric', 'min:0', 'max:1000'],
            'raw_score' => ['nullable', 'numeric', 'min:0', 'max:1000'],
        ];
    }

    public function attributes(): array
    {
        return [
            'scores.*.criterion_id' => 'criterion',
            'scores.*.points' => 'points',
        ];
    }
}
