<?php

namespace App\Services;

use App\Exceptions\BusinessRuleException;
use App\Models\Assignment;
use Illuminate\Support\Facades\DB;

class RubricService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * Replace the whole rubric in one transaction. Positions follow array order and
     * max_points becomes the sum of the criteria. Locked once any submission is graded.
     *
     * @param  list<array{title: string, description?: ?string, max_points: numeric}>  $criteria
     */
    public function replace(Assignment $assignment, array $criteria): Assignment
    {
        if ($assignment->hasGrades()) {
            throw new BusinessRuleException('rubric-locked', 'The rubric is locked because grading has started.', 409);
        }

        DB::transaction(function () use ($assignment, $criteria) {
            $assignment->rubric()->delete();

            foreach (array_values($criteria) as $position => $criterion) {
                $assignment->rubric()->create([
                    'title' => $criterion['title'],
                    'description' => $criterion['description'] ?? null,
                    'max_points' => round((float) $criterion['max_points'], 2),
                    'position' => $position,
                ]);
            }

            if ($criteria !== []) {
                $assignment->update([
                    'max_points' => round(array_sum(array_map(fn (array $c) => (float) $c['max_points'], $criteria)), 2),
                ]);
            }
        });

        $this->audit->log('assignment.rubric_updated', $assignment, [
            'criteria' => count($criteria),
            'max_points' => (float) $assignment->max_points,
        ]);

        return $assignment->load('rubric');
    }
}
