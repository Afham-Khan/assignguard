<?php

namespace App\Http\Requests\Courses;

use App\Models\ReferenceDocument;
use App\Services\Extraction\TextExtractor;
use App\Services\SettingsService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreReferenceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', [ReferenceDocument::class, $this->route('course')]);
    }

    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'extensions:'.implode(',', TextExtractor::supportedExtensions()), 'max:'.($this->maxMb() * 1024)],
            'title' => ['nullable', 'string', 'max:190'],
            'assignment_id' => [
                'nullable', 'integer',
                Rule::exists('assignments', 'id')->where('course_id', $this->route('course')->id),
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'file.extensions' => 'Upload a PDF, Word (.docx), text, Markdown or source-code file.',
            'file.max' => "The file may not be larger than {$this->maxMb()} MB.",
            'assignment_id.exists' => 'Choose an assignment from this course.',
        ];
    }

    private function maxMb(): int
    {
        return (int) app(SettingsService::class)->get('max_upload_mb');
    }
}
