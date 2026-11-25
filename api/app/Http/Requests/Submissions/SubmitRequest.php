<?php

namespace App\Http\Requests\Submissions;

use Illuminate\Foundation\Http\FormRequest;

/** Shape only. Deadline, attempts, type, size and content rules are business rules in SubmissionService. */
class SubmitRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('submit', $this->route('assignment'));
    }

    public function rules(): array
    {
        return [
            'file' => ['required', 'file'],
            'note' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function messages(): array
    {
        return [
            'file.required' => 'Choose a file to submit.',
            'file.file' => 'The file did not upload correctly. Please try again.',
        ];
    }
}
