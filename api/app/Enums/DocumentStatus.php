<?php

namespace App\Enums;

enum DocumentStatus: string
{
    use HasValues;

    case Pending = 'pending';
    case Ready = 'ready';
    case Failed = 'failed';
    case Empty = 'empty';
}
