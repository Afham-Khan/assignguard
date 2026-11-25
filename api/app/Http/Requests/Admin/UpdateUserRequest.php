<?php

namespace App\Http\Requests\Admin;

use App\Enums\Role;
use Illuminate\Validation\Rule;

class UpdateUserRequest extends StoreUserRequest
{
    public function rules(): array
    {
        $user = $this->route('user');
        $role = $this->input('role', $user->role->value);

        return [
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:120'],
            'email' => ['sometimes', 'required', 'string', 'email:rfc', 'max:190', Rule::unique('users', 'email')->ignore($user->id)],
            'role' => ['sometimes', 'required', Rule::enum(Role::class)],
            'student_no' => [
                'sometimes', 'nullable', Rule::prohibitedIf($role !== Role::Student->value), 'string', 'max:32',
                Rule::unique('users', 'student_no')->ignore($user->id),
            ],
            'department' => ['sometimes', 'nullable', 'string', 'max:120'],
        ];
    }

    public function messages(): array
    {
        return [
            ...parent::messages(),
            'student_no.prohibited' => 'Only students have a student number.',
        ];
    }
}
