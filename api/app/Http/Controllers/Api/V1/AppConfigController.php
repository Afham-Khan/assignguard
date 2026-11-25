<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\Ai\GeminiClient;
use App\Services\Extraction\TextExtractor;
use App\Services\SettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

/** Public, read-only: what the SPA needs before sign-in (branding, upload limits, whether AI help is on). */
class AppConfigController extends Controller
{
    public function __invoke(SettingsService $settings, GeminiClient $gemini): JsonResponse
    {
        return ApiResponse::ok([
            'app_name' => config('app.name'),
            'institution_name' => $settings->get('institution_name'),
            'ai_available' => $gemini->unavailableReason() === null,
            'max_upload_mb' => (int) $settings->get('max_upload_mb'),
            'default_max_file_mb' => $settings->defaultMaxFileMb(),
            'default_allowed_extensions' => $settings->get('default_allowed_extensions'),
            'supported_extensions' => TextExtractor::supportedExtensions(),
            'display_timezone' => config('app.display_timezone'),
        ]);
    }
}
