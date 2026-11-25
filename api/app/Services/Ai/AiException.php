<?php

namespace App\Services\Ai;

use RuntimeException;

/** Any reason the AI helper could not produce a usable answer; `reason` is reported to the client as fallback_reason. */
class AiException extends RuntimeException
{
    public function __construct(public readonly string $reason, string $message = '')
    {
        parent::__construct($message ?: $reason);
    }
}
