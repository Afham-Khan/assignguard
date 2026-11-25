<?php

namespace App\Http\Requests\Courses;

use App\Models\Course;
use Illuminate\Foundation\Http\FormRequest;

class StoreCourseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', Course::class);
    }

    protected function prepareForValidation(): void
    {
        foreach (['code', 'title', 'section', 'term', 'description'] as $field) {
            if (is_string($this->input($field))) {
                $value = trim($this->input($field));
                $this->merge([$field => $value === '' ? null : $value]);
            }
        }

        if (is_string($this->input('code'))) {
            $this->merge(['code' => mb_strtoupper($this->input('code'))]);
        }
    }

    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:20', 'regex:/^[A-Z0-9][A-Z0-9\- ]*$/'],
            'title' => ['required', 'string', 'min:3', 'max:190'],
            'section' => ['nullable', 'string', 'max:20'],
            'term' => ['required', 'string', 'max:40'],
            'description' => ['nullable', 'string', 'max:5000'],
            'join_enabled' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'code.regex' => 'Course code may contain letters, numbers, spaces and dashes, e.g. SE-312.',
        ];
    }
}
