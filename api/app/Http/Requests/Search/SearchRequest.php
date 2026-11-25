<?php

namespace App\Http\Requests\Search;

use Illuminate\Foundation\Http\FormRequest;

class SearchRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'q' => ['required', 'string', 'min:2', 'max:100'],
        ];
    }

    public function messages(): array
    {
        return [
            'q.required' => 'Type at least 2 characters to search.',
            'q.min' => 'Type at least 2 characters to search.',
            'q.max' => 'Search is limited to 100 characters.',
        ];
    }
}
