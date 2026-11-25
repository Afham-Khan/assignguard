import { ChevronRight, FileCode2, FileText } from 'lucide-react'
import { Link } from 'react-router'
import { formatScore, formatShortDateTime } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { IconTile, StatusPill } from '@/shared/ui'
import { deadlineFor, studentStatus } from '../assignmentStatus'

/** One assignment in a student list: what it is, when it is due, and where the student stands. */
export function StudentAssignmentRow({ assignment: a, showCourse, className, style }) {
  const status = studentStatus(a)
  const due = deadlineFor(a)
  const showDue = a.is_open && status.key === 'not_submitted'
  return (
    <li className={cn('animate-rise-in', className)} style={style}>
      <Link
        to={`/assignments/${a.id}`}
        className="group flex min-w-0 items-center gap-3.5 px-4 py-3.5 transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-offset-[-2px] sm:px-5"
      >
        <IconTile icon={a.kind === 'code' ? FileCode2 : FileText} tone={status.key === 'missing' ? 'danger' : status.key === 'graded' ? 'success' : 'neutral'} size="sm" className="max-[400px]:hidden" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink" title={a.title}>{a.title}</p>
          <p className="mt-0.5 truncate text-13 text-ink-subtle">
            {showCourse && a.course ? <span className="font-mono">{a.course.code} · </span> : null}
            Due {formatShortDateTime(a.due_at)} · {formatScore(a.max_points)} pts
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
          {showDue ? (
            <StatusPill tone={due.tone} size="sm" dot={false}>
              {due.text}
            </StatusPill>
          ) : null}
          <StatusPill tone={status.tone} size="sm">
            {status.label}
          </StatusPill>
        </div>
        <ChevronRight className="size-4 shrink-0 text-ink-subtle transition-colors group-hover:text-ink max-sm:hidden" aria-hidden="true" />
      </Link>
    </li>
  )
}
