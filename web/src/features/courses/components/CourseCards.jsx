import { ArrowUpRight, CalendarClock, CheckCircle2, ClipboardCheck, FileText, KeyRound, Users } from 'lucide-react'
import { Link } from 'react-router'
import { formatCount } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { Avatar, Badge, Skeleton, StatusPill } from '@/shared/ui'
import { deadlineFor } from '@/features/assignments/assignmentStatus'

const cardClass =
  'group flex h-full min-w-0 flex-col rounded-xl border border-line bg-surface shadow-card transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-raised focus-visible:outline-offset-2'

function CardTop({ course }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Badge tone="action" mono>
          {course.code}
        </Badge>
        <span className="truncate text-13 text-ink-subtle">{[course.term, course.section ? `Section ${course.section}` : null].filter(Boolean).join(' · ')}</span>
      </div>
      <ArrowUpRight className="size-4 shrink-0 text-ink-subtle transition-colors group-hover:text-action" aria-hidden="true" />
    </div>
  )
}

/**
 * Student course card: who teaches it and what is due next.
 * `next` is the next open assignment the student still has to hand in (or null), `nextLoading` while counting.
 */
export function StudentCourseCard({ course, next, openCount, nextLoading }) {
  const due = next ? deadlineFor(next) : null
  return (
    <Link to={`/courses/${course.id}`} className={cardClass}>
      <div className="flex flex-1 flex-col p-5">
        <CardTop course={course} />
        <h3 className="mt-3 line-clamp-2 font-display text-base font-semibold leading-snug text-ink">{course.title}</h3>
        {course.teacher ? (
          <p className="mt-2 flex min-w-0 items-center gap-2 text-13 text-ink-muted">
            <Avatar name={course.teacher.name} size="xs" />
            <span className="truncate">{course.teacher.name}</span>
          </p>
        ) : null}
      </div>
      <div className="border-t border-line px-5 py-3.5">
        {nextLoading ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ) : next ? (
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink-subtle">Next to hand in</p>
            <div className="mt-1 flex min-w-0 items-center justify-between gap-3">
              <span className="truncate text-sm font-medium text-ink">{next.title}</span>
              <StatusPill tone={due.tone} size="sm">
                {due.text}
              </StatusPill>
            </div>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-13 text-ink-muted">
            <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
            Nothing to hand in right now
          </p>
        )}
      </div>
      <div className="flex items-center gap-4 rounded-b-xl border-t border-line bg-surface-sunk px-5 py-2.5 text-13 text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <FileText className="size-3.5 text-ink-subtle" aria-hidden="true" />
          {formatCount(course.assignments_count ?? 0)} {course.assignments_count === 1 ? 'assignment' : 'assignments'}
        </span>
        {openCount ? (
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock className="size-3.5 text-ink-subtle" aria-hidden="true" />
            {openCount} open
          </span>
        ) : null}
      </div>
    </Link>
  )
}

function Stat({ icon: Icon, label, value, tone }) {
  return (
    <div className="min-w-0 px-4 py-3">
      <p className="flex items-center gap-1.5 text-xs text-ink-subtle">
        <Icon className="size-3.5" aria-hidden="true" />
        {label}
      </p>
      <p className={cn('mt-0.5 font-display text-lg font-semibold tabular-nums text-ink', tone)}>{formatCount(value ?? 0)}</p>
    </div>
  )
}

/** Teacher/admin course card: workload at a glance (students, assignments, still to grade) + join status. */
export function TeacherCourseCard({ course }) {
  return (
    <Link to={`/courses/${course.id}`} className={cn(cardClass, course.is_archived && 'opacity-80')}>
      <div className="flex flex-1 flex-col p-5">
        <CardTop course={course} />
        <h3 className="mt-3 line-clamp-2 font-display text-base font-semibold leading-snug text-ink">{course.title}</h3>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-13 text-ink-muted">
          {course.is_archived ? <StatusPill status="archived" size="sm" /> : null}
          {course.join_code ? (
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="size-3.5 text-ink-subtle" aria-hidden="true" />
              <span className="font-mono">{course.join_code}</span>
              <span className="text-ink-subtle">· {course.join_enabled ? 'joining on' : 'joining off'}</span>
            </span>
          ) : null}
        </div>
      </div>
      <div className="grid grid-cols-3 divide-x divide-line rounded-b-xl border-t border-line bg-surface-sunk">
        <Stat icon={Users} label="Students" value={course.students_count} />
        <Stat icon={FileText} label="Assignments" value={course.assignments_count} />
        <Stat icon={ClipboardCheck} label="To grade" value={course.pending_grading_count} tone={course.pending_grading_count ? 'text-warning' : undefined} />
      </div>
    </Link>
  )
}

export function CourseCardSkeleton() {
  return (
    <div className="rounded-xl border border-line bg-surface shadow-card" role="status" aria-label="Loading">
      <div className="p-5">
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-3.5 w-24" />
        </div>
        <Skeleton className="mt-4 h-4 w-3/4" />
        <Skeleton className="mt-3 h-3.5 w-1/2" />
      </div>
      <div className="border-t border-line px-5 py-4">
        <Skeleton className="h-3.5 w-2/3" />
      </div>
    </div>
  )
}
