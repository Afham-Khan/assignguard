<?php

namespace App\Http\Requests\Similarity;

use App\Enums\MatchReview;
use App\Http\Requests\ListRequest;
use Illuminate\Validation\Rule;

class ListMatchesRequest extends ListRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewSubmissions', $this->route('assignment'));
    }

    protected function sortable(): array
    {
        return ['score', 'created_at'];
    }

    protected function filters(): array
    {
        return [
            'review_status' => ['nullable', Rule::in(MatchReview::values())],
            'min_score' => ['nullable', 'numeric', 'between:0,100'],
        ];
    }
}
