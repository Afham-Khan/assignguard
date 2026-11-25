<?php

namespace App\Http\Requests\Similarity;

use App\Enums\MatchReview;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ReviewMatchRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('review', $this->route('match'));
    }

    public function rules(): array
    {
        return [
            'status' => ['required', Rule::in(MatchReview::values())],
            'note' => ['nullable', 'string', 'max:2000', Rule::requiredIf($this->input('status') === MatchReview::Confirmed->value)],
        ];
    }

    public function messages(): array
    {
        return [
            'status.in' => 'Status must be pending, dismissed or confirmed.',
            'note.required' => 'Add a note explaining why this match is confirmed.',
        ];
    }
}
