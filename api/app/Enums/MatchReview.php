<?php

namespace App\Enums;

enum MatchReview: string
{
    use HasValues;

    case Pending = 'pending';
    case Dismissed = 'dismissed';
    case Confirmed = 'confirmed';
}
