<?php

namespace App\Http\Resources;

use App\Models\RubricCriterion;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin RubricCriterion */
class RubricCriterionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'description' => $this->description,
            'max_points' => (float) $this->max_points,
            'position' => $this->position,
        ];
    }
}
