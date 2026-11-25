<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateSettingsRequest;
use App\Services\AuditLogger;
use App\Services\Extraction\TextExtractor;
use App\Services\SettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class SettingsController extends Controller
{
    public function __construct(private readonly SettingsService $settings) {}

    public function show(): JsonResponse
    {
        return ApiResponse::ok($this->payload());
    }

    public function update(UpdateSettingsRequest $request, AuditLogger $audit): JsonResponse
    {
        $values = $request->settings();
        $changed = array_keys(array_filter($values, fn ($value, $key) => $this->settings->get($key) !== $value, ARRAY_FILTER_USE_BOTH));

        if ($changed) {
            $this->settings->setMany(array_intersect_key($values, array_flip($changed)));
            $audit->log('settings.updated', null, ['keys' => $changed]);
        }

        return ApiResponse::ok($this->payload(), 'Settings saved.');
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(): array
    {
        return [
            'values' => $this->settings->all(),
            'supported_extensions' => TextExtractor::supportedExtensions(),
        ];
    }
}
