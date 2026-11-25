<?php

namespace App\Support;

final class UserAgent
{
    private const BROWSERS = [
        'Edge' => '/Edg(?:e|A|iOS)?\/([\d.]+)/',
        'Opera' => '/(?:OPR|Opera)\/([\d.]+)/',
        'Samsung Internet' => '/SamsungBrowser\/([\d.]+)/',
        'Firefox' => '/(?:Firefox|FxiOS)\/([\d.]+)/',
        'Chrome' => '/(?:Chrome|CriOS)\/([\d.]+)/',
        'Safari' => '/Version\/([\d.]+).*Safari/',
    ];

    private const PLATFORMS = [
        'iPadOS' => '/iPad/',
        'iOS' => '/iPhone|iPod/',
        'Android' => '/Android/',
        'Windows' => '/Windows NT/',
        'ChromeOS' => '/CrOS/',
        'macOS' => '/Macintosh|Mac OS X/',
        'Linux' => '/Linux/',
    ];

    /**
     * @return array{browser: string, os: string, device: string, label: string}
     */
    public static function describe(?string $userAgent): array
    {
        $ua = (string) $userAgent;

        $browser = 'Unknown browser';
        foreach (self::BROWSERS as $name => $pattern) {
            if (preg_match($pattern, $ua, $m)) {
                $browser = $name.' '.explode('.', $m[1])[0];
                break;
            }
        }

        $os = 'Unknown OS';
        foreach (self::PLATFORMS as $name => $pattern) {
            if (preg_match($pattern, $ua)) {
                $os = $name;
                break;
            }
        }

        $device = match (true) {
            $os === 'iPadOS' || str_contains($ua, 'Tablet') => 'tablet',
            str_contains($ua, 'Mobile') || $os === 'iOS' => 'mobile',
            default => 'desktop',
        };

        return [
            'browser' => $browser,
            'os' => $os,
            'device' => $device,
            'label' => "{$browser} on {$os}",
        ];
    }
}
