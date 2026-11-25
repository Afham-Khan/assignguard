<?php

namespace App\Http\Requests\Courses;

use App\Http\Requests\ListRequest;
use App\Services\CourseService;
use Illuminate\Validation\Rule;

class ListCoursesRequest extends ListRequest
{
    protected function sortable(): array
    {
        return CourseService::SORTABLE;
    }

    protected function filters(): array
    {
        return [
            'term' => ['nullable', 'string', 'max:40'],
            'archived' => ['nullable', Rule::in(['true', 'false', '1', '0', 'all'])],
            'teacher_id' => ['nullable', 'integer'],
        ];
    }
}
