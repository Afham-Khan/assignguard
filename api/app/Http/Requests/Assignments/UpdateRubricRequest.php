<?php

namespace App\Http\Requests\Assignments;

use Illuminate\Foundation\Http\FormRequest;

class UpdateRubricRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('manage', $this->route('assignment'));
    }

    public function rules(): array
    {
        return [
            'criteria' => ['present', 'array', 'max:20'],
            'criteria.*.title' => ['required', 'string', 'min:2', 'max:200'],
            'criteria.*.description' => ['nullable', 'string', 'max:2000'],
            'criteria.*.max_points' => ['required', 'numeric', 'gt:0', 'max:1000'],
        ];
    }

    public function attributes(): array
    {
        return [
            'criteria.*.title' => 'criterion title',
            'criteria.*.max_points' => 'criterion points',
        ];
    }
}
