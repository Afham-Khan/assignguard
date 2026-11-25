<?php

namespace App\Services;

use App\Enums\AssignmentStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\User;
use App\Notifications\AssignmentPublished;
use BackedEnum;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

class AssignmentService
{
    private const LOCKED_AFTER_SUBMISSION = ['kind', 'allowed_extensions'];

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly SettingsService $settings,
        private readonly AssignmentFileService $files,
    ) {}

    /**
     * Teachers/admins see every status with progress counts; students see visible assignments
     * with their own submission attached.
     *
     * @param  array{search?: ?string, status?: ?string, sort?: ?string, direction?: ?string}  $filters
     */
    public function listForCourse(Course $course, User $viewer, array $filters, int $perPage): LengthAwarePaginator
    {
        $query = $course->assignments()->getQuery()->search($filters['search'] ?? null);

        if ($viewer->isStudent()) {
            $query->visibleToStudents()
                ->with(['submissions' => fn ($q) => $q->where('student_id', $viewer->id)]);
        } else {
            $query->when($filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('status', $status))
                ->withCount([
                    'submissions as submitted_count',
                    'submissions as graded_count' => fn (Builder $q) => $q->whereNotNull('graded_at'),
                    'submissions as released_count' => fn (Builder $q) => $q->whereNotNull('released_at'),
                    'submissions as flagged_count' => fn (Builder $q) => $q->where('flagged', true),
                    'submissions as late_count' => fn (Builder $q) => $q->where('is_late', true),
                ]);
        }

        $sort = in_array($filters['sort'] ?? null, ['due_at', 'title', 'created_at'], true) ? $filters['sort'] : 'due_at';
        $direction = ($filters['direction'] ?? 'asc') === 'desc' ? 'desc' : 'asc';

        $paginator = $query->orderByRaw("{$sort} {$direction} NULLS LAST")->orderBy('id')->paginate($perPage);

        if (! $viewer->isStudent()) {
            $enrolled = $course->students()->count();
            $paginator->getCollection()->each(fn (Assignment $a) => $a->setAttribute('enrolled_count', $enrolled));
        }

        return $paginator;
    }

    public function create(Course $course, User $teacher, array $data): Assignment
    {
        $assignment = $course->assignments()->create([
            'allowed_extensions' => $this->settings->get('default_allowed_extensions'),
            'max_file_mb' => min(10, (int) $this->settings->get('max_upload_mb')),
            'similarity_threshold' => (int) $this->settings->get('default_similarity_threshold'),
            ...$data,
            'status' => AssignmentStatus::Draft,
            'created_by' => $teacher->id,
        ]);

        $this->audit->log('assignment.created', $assignment, ['title' => $assignment->title]);

        return $assignment;
    }

    public function update(Assignment $assignment, array $data): Assignment
    {
        if ($assignment->hasSubmissions()) {
            foreach (self::LOCKED_AFTER_SUBMISSION as $field) {
                if (array_key_exists($field, $data) && $this->differs($assignment, $field, $data[$field])) {
                    throw new BusinessRuleException('has-submissions',
                        'The assignment type and allowed file types cannot change after students have submitted.', 409);
                }
            }
        }

        if (array_key_exists('max_points', $data) && $this->differs($assignment, 'max_points', $data['max_points'])) {
            if ($assignment->rubric()->exists()) {
                throw new BusinessRuleException('rubric-defines-points',
                    'Max points come from the rubric. Edit the rubric criteria instead.', 409);
            }
            if ($assignment->hasGrades()) {
                throw new BusinessRuleException('rubric-locked', 'Max points cannot change after grading has started.', 409);
            }
        }

        $assignment->fill($data);
        $changed = array_keys($assignment->getDirty());
        $assignment->save();

        if ($changed) {
            $this->audit->log('assignment.updated', $assignment, ['fields' => $changed]);
        }

        return $assignment;
    }

    /**
     * Draft → published. If publish_at is in the future the assignment stays invisible to students
     * (status published, "scheduled") and the scheduler announces it once publish_at passes.
     */
    public function publish(Assignment $assignment): Assignment
    {
        if (! $assignment->isDraft()) {
            throw new BusinessRuleException('conflict', 'Only draft assignments can be published.', 409);
        }

        $this->assertSchedulable($assignment);

        if (! $assignment->rubric()->exists() && (float) $assignment->max_points <= 0) {
            throw new BusinessRuleException('rubric-required', 'Add rubric criteria or set max points before publishing.');
        }

        $assignment->update(['status' => AssignmentStatus::Published]);
        $this->audit->log('assignment.published', $assignment, [
            'publish_at' => $assignment->publish_at?->toIso8601ZuluString(),
        ]);

        $this->announce($assignment);

        return $assignment;
    }

    /**
     * Notify enrolled students once. Safe to call repeatedly (publish + scheduler):
     * the conditional UPDATE on announced_at lets exactly one caller win.
     */
    public function announce(Assignment $assignment): bool
    {
        if (! $assignment->isVisibleToStudents() || $assignment->status !== AssignmentStatus::Published) {
            return false;
        }

        $claimed = Assignment::query()->whereKey($assignment->id)->whereNull('announced_at')
            ->update(['announced_at' => now()]);

        if ($claimed === 0) {
            return false;
        }

        $assignment->refresh();
        $students = $assignment->course()->firstOrFail()->students()->where('is_active', true)->get();
        Notification::send($students, new AssignmentPublished($assignment));

        $this->audit->log('assignment.announced', $assignment, ['recipients' => $students->count()]);

        return true;
    }

    public function close(Assignment $assignment): Assignment
    {
        if ($assignment->status !== AssignmentStatus::Published) {
            throw new BusinessRuleException('conflict', 'Only published assignments can be closed.', 409);
        }

        $assignment->update(['status' => AssignmentStatus::Closed]);
        $this->audit->log('assignment.closed', $assignment);

        return $assignment;
    }

    public function reopen(Assignment $assignment): Assignment
    {
        if ($assignment->status !== AssignmentStatus::Closed) {
            throw new BusinessRuleException('conflict', 'Only closed assignments can be reopened.', 409);
        }

        $this->assertSchedulable($assignment);

        $assignment->update(['status' => AssignmentStatus::Published]);
        $this->audit->log('assignment.reopened', $assignment);

        return $assignment;
    }

    /** Copy settings, rubric and handout files into a new draft; dates are cleared for the teacher to set. */
    public function duplicate(Assignment $source, User $teacher): Assignment
    {
        $copy = DB::transaction(function () use ($source, $teacher) {
            $copy = $source->replicate(['status', 'publish_at', 'announced_at', 'due_at', 'late_until', 'created_by']);
            $copy->fill([
                'title' => mb_substr($source->title, 0, 193).' (copy)',
                'status' => AssignmentStatus::Draft,
                'created_by' => $teacher->id,
            ])->save();

            foreach ($source->rubric()->get() as $criterion) {
                $copy->rubric()->create($criterion->only(['title', 'description', 'max_points', 'position']));
            }

            return $copy;
        });

        $this->files->copyAll($source, $copy);
        $this->audit->log('assignment.duplicated', $copy, ['source_id' => $source->id]);

        return $copy;
    }

    public function delete(Assignment $assignment): void
    {
        if ($assignment->hasSubmissions()) {
            throw new BusinessRuleException('has-submissions',
                'This assignment has submissions and cannot be deleted. Close it instead.', 409);
        }

        DB::transaction(function () use ($assignment) {
            $this->files->deleteAll($assignment);
            $this->audit->log('assignment.deleted', $assignment, ['title' => $assignment->title]);
            $assignment->delete();
        });
    }

    private function assertSchedulable(Assignment $assignment): void
    {
        if ($assignment->due_at === null) {
            throw new BusinessRuleException('due-date-required', 'Set a due date before publishing.');
        }

        if ($assignment->closesAt()->isPast()) {
            throw new BusinessRuleException('due-in-past', 'The due date (or late window) has already passed. Move it to the future first.');
        }
    }

    private function differs(Assignment $assignment, string $field, mixed $value): bool
    {
        $current = $assignment->getAttribute($field);

        return match (true) {
            is_array($current) => array_values($current) !== array_values((array) $value),
            $current instanceof BackedEnum => $current->value !== $value,
            $field === 'max_points' => (float) $current !== (float) $value,
            default => $current != $value,
        };
    }
}
