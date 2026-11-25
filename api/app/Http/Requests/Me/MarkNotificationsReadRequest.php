<?php

namespace App\Http\Requests\Me;

use Illuminate\Foundation\Http\FormRequest;

class MarkNotificationsReadRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'all' => ['sometimes', 'boolean'],
            'ids' => ['required_without:all', 'array', 'max:100'],
            'ids.*' => ['uuid'],
        ];
    }

    public function messages(): array
    {
        return [
            'ids.required_without' => 'Choose notifications to mark as read, or mark all.',
        ];
    }
}
