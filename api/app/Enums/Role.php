<?php

namespace App\Enums;

enum Role: string
{
    use HasValues;

    case Admin = 'admin';
    case Teacher = 'teacher';
    case Student = 'student';
}
