<?php

namespace App\Http\Requests\Courses;

use App\Http\Requests\ListRequest;
use App\Services\EnrollmentService;

class ListStudentsRequest extends ListRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewStudents', $this->route('course'));
    }

    protected function sortable(): array
    {
        return EnrollmentService::SORTABLE;
    }
}
