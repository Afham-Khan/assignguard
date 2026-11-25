<?php

namespace App\Http\Requests\Courses;

use App\Http\Requests\CsvImportRequest;

class ImportStudentsRequest extends CsvImportRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('manage', $this->route('course'));
    }
}
