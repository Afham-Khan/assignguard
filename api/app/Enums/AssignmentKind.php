<?php

namespace App\Enums;

enum AssignmentKind: string
{
    use HasValues;

    case Text = 'text';
    case Code = 'code';
}
