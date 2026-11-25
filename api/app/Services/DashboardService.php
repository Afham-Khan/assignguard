<?php

namespace App\Services;

use App\Enums\Role;
use App\Models\User;

class DashboardService
{
    /**
     * @return array<string, mixed>
     */
    public function for(User $user): array
    {
        return match ($user->role) {
            Role::Admin => $this->admin($user),
            Role::Teacher => $this->teacher($user),
            Role::Student => $this->student($user),
        };
    }

    /**
     * @return array<string, mixed>
     */
    protected function admin(User $user): array
    {
        return [];
    }

    /**
     * @return array<string, mixed>
     */
    protected function teacher(User $user): array
    {
        return [];
    }

    /**
     * @return array<string, mixed>
     */
    protected function student(User $user): array
    {
        return [];
    }
}
