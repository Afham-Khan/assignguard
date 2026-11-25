<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Shared query-string rules for list endpoints: ?search&sort&direction plus resource filters.
 * Sorting is limited to a whitelist so user input never reaches ORDER BY unchecked.
 */
abstract class ListRequest extends FormRequest
{
    /**
     * @return list<string>
     */
    abstract protected function sortable(): array;

    /**
     * @return array<string, mixed>
     */
    protected function filters(): array
    {
        return [];
    }

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:100'],
            'sort' => ['nullable', Rule::in($this->sortable())],
            'direction' => ['nullable', Rule::in(['asc', 'desc'])],
            ...$this->filters(),
        ];
    }

    public function messages(): array
    {
        return [
            'sort.in' => 'You can sort by: '.implode(', ', $this->sortable()).'.',
        ];
    }
}
