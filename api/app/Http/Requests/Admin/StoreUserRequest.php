<?php

namespace App\Http\Requests\Admin;

use App\Enums\Role;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreUserRequest extends FormRequest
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

        if (is_string($this->name)) {
            $this->merge(['name' => trim($this->name)]);
        }

        if ($this->has('student_no')) {
            $this->merge(['student_no' => is_string($this->student_no) && trim($this->student_no) !== ''
                ? mb_strtoupper(trim($this->student_no))
                : null]);
        }
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'email' => ['required', 'string', 'email:rfc', 'max:190', Rule::unique('users', 'email')],
            'role' => ['required', Rule::enum(Role::class)],
            'student_no' => ['nullable', 'prohibited_unless:role,student', 'string', 'max:32', Rule::unique('users', 'student_no')],
            'department' => ['nullable', 'string', 'max:120'],
        ];
    }

    public function messages(): array
    {
        return [
            'email.unique' => 'An account with this email already exists.',
            'student_no.unique' => 'This student number is already registered.',
            'student_no.prohibited_unless' => 'Only students have a student number.',
        ];
    }
}
