<?php

namespace App\Enums;

enum DocumentSource: string
{
    use HasValues;

    case Submission = 'submission';
    case Reference = 'reference';
    case Starter = 'starter';
}
