<?php

namespace App\Http\Requests\Assignments;

use App\Enums\AssignmentKind;
use App\Models\Assignment;
use App\Services\Extraction\TextExtractor;
use App\Services\SettingsService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreAssignmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', [Assignment::class, $this->route('course')]);
    }

    protected function prepareForValidation(): void
    {
        if (is_array($this->allowed_extensions)) {
            $this->merge(['allowed_extensions' => array_values(array_unique(array_map(
                fn ($ext) => is_string($ext) ? strtolower(ltrim(trim($ext), '.')) : $ext,
                $this->allowed_extensions,
            )))]);
        }
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'min:3', 'max:200'],
            'instructions' => ['nullable', 'string', 'max:20000'],
            'kind' => [Rule::enum(AssignmentKind::class)],
            'publish_at' => ['nullable', 'date', 'before:due_at'],
            'due_at' => ['required', 'date', 'after:now'],
            'late_until' => ['nullable', 'date', 'after_or_equal:due_at'],
            ...$this->settingRules(),
        ];
    }

    /** Rules shared with UpdateAssignmentRequest. */
    protected function settingRules(): array
    {
        $maxUpload = (int) app(SettingsService::class)->get('max_upload_mb');

        return [
            'late_penalty_per_day' => ['numeric', 'min:0', 'max:100'],
            'max_points' => ['numeric', 'gt:0', 'max:1000'],
            'allowed_extensions' => ['array', 'min:1'],
            'allowed_extensions.*' => ['string', Rule::in(TextExtractor::supportedExtensions())],
            'max_file_mb' => ['integer', 'min:1', "max:{$maxUpload}"],
            'max_attempts' => ['integer', 'min:1', 'max:10'],
            'similarity_enabled' => ['boolean'],
            'similarity_threshold' => ['integer', 'min:10', 'max:95'],
            'show_similarity_to_students' => ['boolean'],
            'starter_text' => ['nullable', 'string', 'max:20000'],
        ];
    }

    public function messages(): array
    {
        return [
            'due_at.after' => 'The due date must be in the future.',
            'late_until.after_or_equal' => 'The late window must end on or after the due date.',
            'publish_at.before' => 'The publish date must be before the due date.',
            'allowed_extensions.*.in' => 'The file type ":input" is not supported.',
            'max_file_mb.max' => 'Files can be at most :max MB (site limit).',
        ];
    }
}
