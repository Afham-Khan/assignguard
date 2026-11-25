<?php

namespace App\Http\Requests\Similarity;

use App\Http\Requests\ListRequest;

class ReviewQueueRequest extends ListRequest
{
    protected function sortable(): array
    {
        return ['score', 'created_at'];
    }

    protected function filters(): array
    {
        return [
            'course_id' => ['nullable', 'integer'],
            'assignment_id' => ['nullable', 'integer'],
        ];
    }
}
