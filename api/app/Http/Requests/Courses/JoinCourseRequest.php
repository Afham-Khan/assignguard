<?php

namespace App\Http\Requests\Courses;

use App\Models\Course;
use Illuminate\Foundation\Http\FormRequest;

class JoinCourseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('join', Course::class);
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->code)) {
            $this->merge(['code' => Course::normalizeJoinCode($this->code)]);
        }
    }

    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'size:8'],
        ];
    }

    public function messages(): array
    {
        return [
            'code.required' => 'Enter the join code your teacher shared.',
            'code.size' => 'Join codes are 8 characters long.',
        ];
    }
}
