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

    protected function listFilters(): array
    {
        return ['role'];
    }

    protected function booleanFilters(): array
    {
        return ['active'];
    }

    protected function filters(): array
    {
        return [
            'role' => ['nullable', 'array', Rule::in(Role::values())],
            'active' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            ...parent::messages(),
            'role.in' => 'Role must be admin, teacher or student.',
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
