<?php

// Waits until the configured database accepts connections (Neon can take a few seconds to wake from suspend).
// Usage: php wait-for-db.php [seconds]

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$deadline = time() + (int) ($argv[1] ?? 60);
$attempt = 0;

while (true) {
    $attempt++;
    try {
        DB::connection()->getPdo();
        DB::select('select 1');
        fwrite(STDERR, "[wait-for-db] database is reachable (attempt {$attempt})\n");
        exit(0);
    } catch (Throwable $e) {
        DB::purge();
        if (time() >= $deadline) {
            fwrite(STDERR, '[wait-for-db] giving up: '.$e->getMessage()."\n");
            exit(1);
        }
        fwrite(STDERR, "[wait-for-db] not ready yet (attempt {$attempt}), retrying in 2s\n");
        sleep(2);
    }
}
