<?php

namespace App\Http\Requests\Ai;

use Illuminate\Foundation\Http\FormRequest;

class SuggestRubricRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('manage', $this->route('assignment'));
    }

    public function rules(): array
    {
        return [
            'criteria_count' => ['nullable', 'integer', 'between:2,8'],
        ];
    }
}
