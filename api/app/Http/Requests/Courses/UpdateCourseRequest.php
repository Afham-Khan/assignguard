<?php

namespace App\Http\Requests\Courses;

class UpdateCourseRequest extends StoreCourseRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('course'));
    }

    public function rules(): array
    {
        return collect(parent::rules())
            ->except('join_enabled')
            ->map(fn (array $rules) => ['sometimes', ...$rules])
            ->all();
    }
}
