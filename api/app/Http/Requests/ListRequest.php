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

    /**
     * Filters that accept one value or several: ?role=teacher, ?role=teacher,student or ?role[]=teacher&role[]=student.
     * Validate them with ['nullable', 'array', Rule::in([...])] so errors stay under the field name.
     *
     * @return list<string>
     */
    protected function listFilters(): array
    {
        return [];
    }

    /**
     * Yes/no filters that accept 1/0/true/false (the "boolean" rule alone rejects "true"/"false").
     *
     * @return list<string>
     */
    protected function booleanFilters(): array
    {
        return [];
    }

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        foreach ($this->listFilters() as $key) {
            $value = $this->input($key);
            if (is_string($value)) {
                $this->merge([$key => array_values(array_filter(array_map('trim', explode(',', $value)), fn ($v) => $v !== ''))]);
            }
        }

        foreach ($this->booleanFilters() as $key) {
            $value = $this->input($key);
            if (is_string($value) && in_array(strtolower($value), ['true', 'false'], true)) {
                $this->merge([$key => strtolower($value) === 'true']);
            }
        }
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
