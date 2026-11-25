<?php

namespace App\Http\Requests\Courses;

use App\Models\Announcement;
use Illuminate\Foundation\Http\FormRequest;

class StoreAnnouncementRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', [Announcement::class, $this->route('course')]);
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'min:3', 'max:190'],
            'body' => ['required', 'string', 'max:10000'],
            'pinned' => ['sometimes', 'boolean'],
        ];
    }
}
