<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\ListRequest;
use Illuminate\Validation\Rule;

class ListAuditLogsRequest extends ListRequest
{
    /** Short subject names the UI can filter by; stored as the model's morph class. */
    public const SUBJECT_TYPES = [
        'User', 'Course', 'Announcement', 'Assignment', 'Submission', 'SubmissionVersion',
        'SimilarityMatch', 'ReferenceDocument', 'AssignmentFile', 'Setting',
    ];

    protected function sortable(): array
    {
        return ['created_at'];
    }

    protected function filters(): array
    {
        return [
            'actor_id' => ['nullable', 'integer'],
            'actor' => ['nullable', 'string', 'max:100'],
            'action' => ['nullable', 'string', 'max:80', 'regex:/^[a-z_.]+$/'],
            'subject_type' => ['nullable', Rule::in(self::SUBJECT_TYPES)],
            'subject_id' => ['nullable', 'integer'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
        ];
    }

    public function messages(): array
    {
        return [
            ...parent::messages(),
            'action.regex' => 'Filter actions by a prefix such as "course." or "auth.login".',
        ];
    }
}
