<?php

namespace App\Services\Ai;

use App\Services\SettingsService;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/** Thin wrapper over Gemini generateContent that always returns decoded JSON or throws AiException. */
class GeminiClient
{
    public const TIMEOUT_SECONDS = 20;

    private const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent';

    public function __construct(private readonly SettingsService $settings) {}

    /** null when Gemini may be used, otherwise the fallback reason. */
    public function unavailableReason(): ?string
    {
        return match (true) {
            ! $this->settings->get('ai_enabled') => 'disabled',
            blank(config('services.gemini.key')) => 'not-configured',
            default => null,
        };
    }

    public function generateJson(string $instruction, array $input, int $maxOutputTokens = 1024): mixed
    {
        $model = (string) config('services.gemini.model');
        if (! preg_match('/^[A-Za-z0-9.\-]+$/', $model)) {
            throw new AiException('not-configured', 'Invalid Gemini model name.');
        }

        try {
            $response = Http::timeout(self::TIMEOUT_SECONDS)
                ->connectTimeout(5)
                ->acceptJson()
                ->withHeaders(['x-goog-api-key' => config('services.gemini.key')])
                ->post(sprintf(self::ENDPOINT, $model), [
                    'systemInstruction' => ['parts' => [['text' => $instruction]]],
                    'contents' => [[
                        'role' => 'user',
                        'parts' => [['text' => json_encode($input, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)]],
                    ]],
                    'generationConfig' => [
                        'temperature' => 0.4,
                        'maxOutputTokens' => $maxOutputTokens,
                        'responseMimeType' => 'application/json',
                    ],
                ]);
        } catch (ConnectionException) {
            throw new AiException('timeout', 'Gemini did not answer in time.');
        }

        if ($response->failed()) {
            throw new AiException('provider-error', 'Gemini returned HTTP '.$response->status().'.');
        }

        $text = $response->json('candidates.0.content.parts.0.text');
        if (! is_string($text)) {
            throw new AiException('malformed-response', 'Gemini returned no text.');
        }

        $text = preg_replace('/^\s*```(?:json)?\s*|\s*```\s*$/i', '', trim($text));
        $data = json_decode((string) $text, true);

        if (json_last_error() !== JSON_ERROR_NONE) {
            throw new AiException('malformed-response', 'Gemini did not return valid JSON.');
        }

        return $data;
    }

    /** Plain text only: no HTML, no markdown emphasis/headings, no control characters, bounded length. */
    public static function sanitize(string $text, int $maxLength): string
    {
        $text = strip_tags($text);
        $text = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $text) ?? '';
        $text = preg_replace(['/\*\*|__|`/', '/^#{1,6}\s*/m', '/\r\n?/', '/\n{3,}/'], ['', '', "\n", "\n\n"], $text);

        return mb_substr(trim((string) $text), 0, $maxLength);
    }
}
