import { CalendarClock, CheckCircle2, FileText, Hourglass, Lock } from 'lucide-react'
import { useMemo } from 'react'
import { errorMessage } from '@/core/query'
import { studentGroup } from '@/features/assignments/assignmentStatus'
import { StudentAssignmentRow } from '@/features/assignments/components/StudentAssignmentRow'
import { ALL_ASSIGNMENTS, useCourseAssignments } from '@/features/assignments/hooks/useAssignments'
import { Card, CardHeader, EmptyState, ErrorState, Skeleton, staggerStyle } from '@/shared/ui'

const GROUPS = [
  { key: 'upcoming', title: 'Upcoming', icon: CalendarClock, description: 'Open and not yet due.' },
  { key: 'late', title: 'Past due', icon: Hourglass, description: 'The due date has passed, but late submissions are still accepted.' },
  { key: 'closed', title: 'Closed', icon: Lock, description: 'No longer accepting submissions.' },
]

export function ListSkeleton({ rows = 4 }) {
  return (
    <ul className="divide-y divide-line" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-3.5 px-5 py-4">
          <Skeleton className="size-8 rounded-lg" />
          <div className="flex-1">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
          <Skeleton className="h-5 w-24 rounded-full" />
        </li>
      ))}
    </ul>
  )
}

/** Student course tab: assignments grouped Upcoming · Past due · Closed, each with the student's status. */
export function StudentAssignmentsTab({ courseId }) {
  const q = useCourseAssignments(courseId, ALL_ASSIGNMENTS)
  const groups = useMemo(() => {
    const out = { upcoming: [], late: [], closed: [] }
    ;(q.data?.data ?? []).forEach((a) => out[studentGroup(a)].push(a))
    out.closed.reverse()
    return out
  }, [q.data])

  if (q.isPending)
    return (
      <Card>
        <CardHeader title="Upcoming" icon={CalendarClock} />
        <ListSkeleton />
      </Card>
    )
  if (q.isError)
    return (
      <Card>
        <ErrorState description={errorMessage(q.error)} onRetry={q.refetch} retrying={q.isFetching} />
      </Card>
    )
  if (!q.data?.data?.length)
    return (
      <Card>
        <EmptyState icon={FileText} tone="neutral" title="No assignments yet" description="When your teacher publishes an assignment it appears here, and you'll get a notification." />
      </Card>
    )

  return (
    <div className="flex flex-col gap-6">
      {GROUPS.map((g) => {
        const items = groups[g.key]
        if (!items.length && g.key !== 'upcoming') return null
        return (
          <Card key={g.key}>
            <CardHeader title={`${g.title} · ${items.length}`} description={g.description} icon={g.icon} />
            {items.length ? (
              <ul className="divide-y divide-line">
                {items.map((a, i) => (
                  <StudentAssignmentRow key={a.id} assignment={a} style={staggerStyle(i)} />
                ))}
              </ul>
            ) : (
              <EmptyState compact icon={CheckCircle2} tone="success" title="Nothing coming up" description="New assignments appear here as soon as they are published." />
            )}
          </Card>
        )
      })}
    </div>
  )
}
