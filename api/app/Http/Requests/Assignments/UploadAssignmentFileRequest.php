<?php

namespace App\Http\Requests\Assignments;

use App\Services\Extraction\TextExtractor;
use App\Services\SettingsService;
use Illuminate\Foundation\Http\FormRequest;

class UploadAssignmentFileRequest extends FormRequest
{
    private const HANDOUT_EXTENSIONS = ['doc', 'ppt', 'pptx', 'xls', 'xlsx', 'zip', 'png', 'jpg', 'jpeg'];

    public function authorize(): bool
    {
        return $this->user()->can('manage', $this->route('assignment'));
    }

    public function rules(): array
    {
        $maxKb = (int) app(SettingsService::class)->get('max_upload_mb') * 1024;
        $extensions = implode(',', [...TextExtractor::supportedExtensions(), ...self::HANDOUT_EXTENSIONS]);

        return [
            'file' => ['required', 'file', "max:{$maxKb}", "extensions:{$extensions}"],
        ];
    }
}
