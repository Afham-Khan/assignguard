<?php

namespace App\Http\Requests\Admin;

use App\Enums\Role;
use App\Http\Requests\ListRequest;
use App\Services\AdminUserService;
use Illuminate\Validation\Rule;

class ListUsersRequest extends ListRequest
{
    protected function sortable(): array
    {
        return AdminUserService::SORTABLE;
    }

    protected function filters(): array
    {
        return [
            'role' => ['nullable', Rule::enum(Role::class)],
            'active' => ['nullable', 'boolean'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function filtersInput(): array
    {
        $filters = $this->validated();

        if ($this->filled('active')) {
            $filters['active'] = $this->boolean('active');
        }

        return $filters;
    }
}
