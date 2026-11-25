<?php

namespace App\Support;

use Carbon\CarbonInterface;

/**
 * Formatting for text people read (notification bodies, emails). The API itself keeps ISO-8601 UTC;
 * these helpers turn values into "Fri 28 Nov, 11:59 PM" in config('app.display_timezone').
 */
final class Display
{
    /** "Fri 28 Nov, 11:59 PM" */
    public static function dateTime(?CarbonInterface $at): ?string
    {
        return $at?->copy()->setTimezone(self::timezone())->format('D j M, g:i A');
    }

    /** "Fri 28 Nov 2026, 11:59 PM PKT" — emails can be read much later, so they carry the year and zone. */
    public static function dateTimeLong(?CarbonInterface $at): ?string
    {
        return $at?->copy()->setTimezone(self::timezone())->format('D j M Y, g:i A T');
    }

    /** 40.00 → "40", 37.50 → "37.5" */
    public static function points(float|int|string|null $value): string
    {
        if ($value === null) {
            return '–';
        }

        return rtrim(rtrim(number_format((float) $value, 2, '.', ''), '0'), '.');
    }

    /** Absolute SPA link for a path such as "/assignments/12". */
    public static function frontendUrl(string $path): string
    {
        return rtrim((string) config('app.frontend_url'), '/').'/'.ltrim($path, '/');
    }

    private static function timezone(): string
    {
        return (string) config('app.display_timezone', 'Asia/Karachi');
    }
}
