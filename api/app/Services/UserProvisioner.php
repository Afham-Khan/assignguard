<?php

namespace App\Services;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

/**
 * Creates accounts on someone else's behalf (admin, teacher CSV import).
 * The account gets an unguessable random password and the owner receives a password-reset link to choose their own.
 */
class UserProvisioner
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @param  array{name: string, email: string, role: Role|string, student_no?: ?string, department?: ?string}  $data
     */
    public function create(array $data, string $via): User
    {
        $role = $data['role'] instanceof Role ? $data['role'] : Role::from($data['role']);

        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => Str::password(32),
            'role' => $role,
            'student_no' => $role === Role::Student ? ($data['student_no'] ?? null) : null,
            'department' => $data['department'] ?? null,
            'is_active' => true,
        ]);

        $this->audit->log('user.created', $user, ['role' => $role->value, 'via' => $via]);

        $this->sendResetLink($user);

        return $user;
    }

    public function sendResetLink(User $user): string
    {
        return Password::broker()->sendResetLink(['email' => $user->email]);
    }
}
