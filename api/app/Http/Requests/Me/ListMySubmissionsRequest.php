<?php

namespace App\Http\Requests\Me;

use App\Http\Requests\ListRequest;
use App\Services\StudentWorkService;
use Illuminate\Validation\Rule;

class ListMySubmissionsRequest extends ListRequest
{
    protected function sortable(): array
    {
        return StudentWorkService::SORTABLE;
    }

    protected function listFilters(): array
    {
        return ['status'];
    }

    protected function filters(): array
    {
        return [
            'course_id' => ['nullable', 'integer'],
            'status' => ['nullable', 'array', Rule::in(StudentWorkService::STATUSES)],
        ];
    }

    public function messages(): array
    {
        return [
            ...parent::messages(),
            'status.in' => 'Status can be: '.implode(', ', StudentWorkService::STATUSES).'.',
        ];
    }
}
