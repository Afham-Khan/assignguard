<?php

namespace App\Http\Requests\Auth;

use App\Models\Course;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\Validator;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'email' => is_string($this->email) ? mb_strtolower(trim($this->email)) : $this->email,
            'name' => is_string($this->name) ? trim($this->name) : $this->name,
            'student_no' => is_string($this->student_no) && trim($this->student_no) !== '' ? mb_strtoupper(trim($this->student_no)) : null,
            'join_code' => is_string($this->join_code) && trim($this->join_code) !== '' ? Course::normalizeJoinCode($this->join_code) : null,
        ]);
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'email' => ['required', 'string', 'email:rfc', 'max:190', 'unique:users,email'],
            'password' => ['required', 'string', 'confirmed', Password::defaults()],
            'student_no' => ['nullable', 'string', 'max:32', 'unique:users,student_no'],
            'department' => ['nullable', 'string', 'max:120'],
            'join_code' => ['nullable', 'string', 'size:8'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator) {
                if ($validator->errors()->has('join_code') || ! $this->join_code) {
                    return;
                }

                $joinable = Course::query()
                    ->active()
                    ->where('join_code', $this->join_code)
                    ->where('join_enabled', true)
                    ->exists();

                if (! $joinable) {
                    $validator->errors()->add('join_code', 'This join code is not valid or the course is not accepting students.');
                }
            },
        ];
    }

    public function messages(): array
    {
        return [
            'email.unique' => 'An account with this email already exists.',
            'student_no.unique' => 'This student number is already registered.',
        ];
    }
}
