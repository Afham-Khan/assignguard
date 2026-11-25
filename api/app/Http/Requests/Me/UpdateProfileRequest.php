<?php

namespace App\Http\Requests\Me;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->email)) {
            $this->merge(['email' => mb_strtolower(trim($this->email))]);
        }

        if ($this->has('student_no')) {
            $this->merge(['student_no' => is_string($this->student_no) && trim($this->student_no) !== ''
                ? mb_strtoupper(trim($this->student_no))
                : null]);
        }
    }

    public function rules(): array
    {
        $user = $this->user();

        return [
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:120'],
            'email' => ['sometimes', 'required', 'string', 'email:rfc', 'max:190', Rule::unique('users', 'email')->ignore($user->id)],
            'department' => ['sometimes', 'nullable', 'string', 'max:120'],
            'student_no' => [
                Rule::prohibitedIf(! $user->isStudent()),
                'sometimes', 'nullable', 'string', 'max:32',
                Rule::unique('users', 'student_no')->ignore($user->id),
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'email.unique' => 'An account with this email already exists.',
            'student_no.unique' => 'This student number is already registered.',
            'student_no.prohibited' => 'Only students have a student number.',
        ];
    }
}
