<?php

namespace App\Http\Requests\Submissions;

use App\Http\Requests\ListRequest;
use Illuminate\Validation\Rule;

class ListRosterRequest extends ListRequest
{
    public const STATUSES = ['submitted', 'graded', 'returned', 'missing', 'not_required'];

    /** Policy before validation: only the course teacher or an admin learns anything from this request. */
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('viewSubmissions', $this->route('assignment'));
    }

    protected function sortable(): array
    {
        return ['name', 'submitted_at', 'similarity', 'score'];
    }

    protected function listFilters(): array
    {
        return ['status'];
    }

    protected function booleanFilters(): array
    {
        return ['flagged', 'late'];
    }

    protected function filters(): array
    {
        return [
            'status' => ['nullable', 'array', Rule::in(self::STATUSES)],
            'flagged' => ['nullable', 'boolean'],
            'late' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            ...parent::messages(),
            'status.in' => 'Status can be: '.implode(', ', self::STATUSES).'.',
        ];
    }
}
