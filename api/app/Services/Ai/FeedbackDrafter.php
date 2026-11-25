<?php

namespace App\Services\Ai;

interface FeedbackDrafter
{
    /** @throws AiException when no usable draft could be produced */
    public function draft(FeedbackContext $context): string;
}
