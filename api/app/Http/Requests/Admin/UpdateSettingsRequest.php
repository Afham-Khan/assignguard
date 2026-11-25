<?php

namespace App\Http\Requests\Admin;

use App\Services\Extraction\TextExtractor;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_array($this->default_allowed_extensions)) {
            $this->merge(['default_allowed_extensions' => array_values(array_map(
                fn ($ext) => is_string($ext) ? ltrim(mb_strtolower(trim($ext)), '.') : $ext,
                $this->default_allowed_extensions,
            ))]);
        }

        if (is_string($this->institution_name)) {
            $this->merge(['institution_name' => trim($this->institution_name)]);
        }
    }

    public function rules(): array
    {
        return [
            'default_allowed_extensions' => ['sometimes', 'array', 'min:1'],
            'default_allowed_extensions.*' => ['string', 'distinct', Rule::in(TextExtractor::supportedExtensions())],
            'max_upload_mb' => ['sometimes', 'integer', 'between:1,25'],
            'default_max_file_mb' => ['sometimes', 'integer', 'between:1,50'],
            'default_similarity_threshold' => ['sometimes', 'integer', 'between:10,95'],
            'ai_enabled' => ['sometimes', 'boolean'],
            'institution_name' => ['sometimes', 'string', 'min:2', 'max:120'],
        ];
    }

    public function messages(): array
    {
        return [
            'default_allowed_extensions.*.in' => ':input is not a file type AssignGuard can read.',
            'default_allowed_extensions.*.distinct' => 'Each file type should appear once.',
        ];
    }

    /**
     * Validated values with their stored types (booleans and integers, not form strings).
     *
     * @return array<string, mixed>
     */
    public function settings(): array
    {
        $values = $this->validated();

        foreach (['max_upload_mb', 'default_max_file_mb', 'default_similarity_threshold'] as $key) {
            if (array_key_exists($key, $values)) {
                $values[$key] = (int) $values[$key];
            }
        }

        if (array_key_exists('ai_enabled', $values)) {
            $values['ai_enabled'] = $this->boolean('ai_enabled');
        }

        return $values;
    }
}
