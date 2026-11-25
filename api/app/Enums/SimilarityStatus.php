<?php

namespace App\Enums;

enum SimilarityStatus: string
{
    use HasValues;

    case Pending = 'pending';
    case Processing = 'processing';
    case Done = 'done';
    case Failed = 'failed';
    case Skipped = 'skipped';
}
