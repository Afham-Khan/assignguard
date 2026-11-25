<?php

namespace App\Enums;

enum AssignmentStatus: string
{
    use HasValues;

    case Draft = 'draft';
    case Published = 'published';
    case Closed = 'closed';
}
