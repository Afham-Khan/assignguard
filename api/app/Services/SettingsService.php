<?php

namespace App\Services;

use App\Models\Setting;
use Illuminate\Support\Facades\Cache;
use InvalidArgumentException;

class SettingsService
{
    public const DEFAULTS = [
        'default_allowed_extensions' => ['pdf', 'docx', 'txt'],
        'max_upload_mb' => 10,
        'default_max_file_mb' => 10,
        'default_similarity_threshold' => 40,
        'ai_enabled' => true,
        'institution_name' => 'AssignGuard University',
    ];

    private const CACHE_KEY = 'settings.all';

    public function get(string $key, mixed $default = null): mixed
    {
        return $this->all()[$key] ?? $default;
    }

    /**
     * @return array<string, mixed>
     */
    public function all(): array
    {
        $stored = Cache::rememberForever(self::CACHE_KEY, fn () => Setting::query()->pluck('value', 'key')->all());

        return array_replace(self::DEFAULTS, array_intersect_key($stored, self::DEFAULTS));
    }

    /** Pre-filled file limit for a new assignment: the default_max_file_mb setting, never above max_upload_mb. */
    public function defaultMaxFileMb(): int
    {
        return max(1, min((int) $this->get('default_max_file_mb'), (int) $this->get('max_upload_mb')));
    }

    public function set(string $key, mixed $value): void
    {
        $this->setMany([$key => $value]);
    }

    /**
     * @param  array<string, mixed>  $values
     */
    public function setMany(array $values): void
    {
        if ($unknown = array_diff_key($values, self::DEFAULTS)) {
            throw new InvalidArgumentException('Unknown setting: '.implode(', ', array_keys($unknown)));
        }

        foreach ($values as $key => $value) {
            Setting::updateOrCreate(['key' => $key], ['value' => $value]);
        }

        Cache::forget(self::CACHE_KEY);
    }

    public function seedDefaults(): void
    {
        foreach (self::DEFAULTS as $key => $value) {
            Setting::firstOrCreate(['key' => $key], ['value' => $value]);
        }

        Cache::forget(self::CACHE_KEY);
    }
}
