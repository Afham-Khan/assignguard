<?php

namespace App\Http\Requests\Assignments;

use App\Enums\AssignmentKind;
use App\Models\Assignment;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateAssignmentRequest extends StoreAssignmentRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('assignment'));
    }

    public function rules(): array
    {
        $rules = [
            'title' => ['required', 'string', 'min:3', 'max:200'],
            'instructions' => ['nullable', 'string', 'max:20000'],
            'kind' => [Rule::enum(AssignmentKind::class)],
            'publish_at' => ['nullable', 'date'],
            'due_at' => ['required', 'date'],
            'late_until' => ['nullable', 'date'],
            ...$this->settingRules(),
        ];

        return array_map(fn (array $field) => ['sometimes', ...$field], $rules);
    }

    /** Date order is checked against the stored values for fields that are not being changed. */
    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->hasAny(['publish_at', 'due_at', 'late_until'])) {
                return;
            }

            /** @var Assignment $assignment */
            $assignment = $this->route('assignment');
            $date = fn (string $field) => $this->has($field)
                ? ($this->input($field) ? Carbon::parse($this->input($field)) : null)
                : $assignment->{$field};

            [$publish, $due, $late] = [$date('publish_at'), $date('due_at'), $date('late_until')];

            if ($due && $late && $late->lt($due)) {
                $validator->errors()->add('late_until', 'The late window must end on or after the due date.');
            }
            if ($due && $publish && $publish->gte($due)) {
                $validator->errors()->add('publish_at', 'The publish date must be before the due date.');
            }
        }];
    }
}
