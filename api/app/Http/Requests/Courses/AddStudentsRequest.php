<?php

namespace App\Http\Requests\Courses;

use Illuminate\Foundation\Http\FormRequest;

class AddStudentsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('manage', $this->route('course'));
    }

    /**
     * Accepts an array or a pasted block ("a@x.com, b@x.com" / one per line); lowercases and removes duplicates.
     */
    protected function prepareForValidation(): void
    {
        $emails = $this->input('emails');

        if (is_string($emails)) {
            $emails = preg_split('/[\s,;]+/', $emails, -1, PREG_SPLIT_NO_EMPTY);
        }

        if (is_array($emails)) {
            $emails = array_map(fn ($email) => is_string($email) ? mb_strtolower(trim($email)) : $email, $emails);
            $this->merge(['emails' => array_values(array_unique($emails, SORT_REGULAR))]);
        }
    }

    public function rules(): array
    {
        return [
            'emails' => ['required', 'array', 'min:1', 'max:200'],
            'emails.*' => ['required', 'string', 'email:rfc', 'max:190'],
        ];
    }

    public function messages(): array
    {
        return [
            'emails.required' => 'Enter at least one email address.',
            'emails.max' => 'Add at most 200 students at a time. Use CSV import for more.',
            'emails.*.email' => ':input is not a valid email address.',
        ];
    }
}
