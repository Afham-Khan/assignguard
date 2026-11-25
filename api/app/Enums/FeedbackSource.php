<?php

namespace App\Enums;

enum FeedbackSource: string
{
    use HasValues;

    case Manual = 'manual';
    case Gemini = 'gemini';
    case Template = 'template';
}
