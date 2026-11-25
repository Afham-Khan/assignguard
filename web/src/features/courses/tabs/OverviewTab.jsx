import { ClipboardCheck, FileText, Plus, ShieldAlert, Users } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { formatDate, formatShortDateTime } from '@/core/format'
import { errorMessage } from '@/core/query'
import { assignmentStatusKey } from '@/features/assignments/assignmentStatus'
import { ALL_ASSIGNMENTS, useCourseAssignments } from '@/features/assignments/hooks/useAssignments'
import { Button, Card, CardBody, CardHeader, EmptyState, ErrorState, FigureStrip, KeyValueList, Markdown, ProgressBar, StatusPill, staggerStyle } from '@/shared/ui'
import { ListSkeleton } from './StudentAssignmentsTab'

// Kept for modules that import it from here; the helper lives in assignmentStatus.js.
export { assignmentStatusKey } from '@/features/assignments/assignmentStatus'

/** Staff overview: headline figures, per-assignment progress, course facts. */
export function OverviewTab({ courseId, course, canManage }) {
  const q = useCourseAssignments(courseId, ALL_ASSIGNMENTS)
  const list = useMemo(() => q.data?.data ?? [], [q.data])
  const flagged = list.reduce((s, a) => s + (a.counts?.flagged ?? 0), 0)
  const live = useMemo(() => list.filter((a) => a.status !== 'draft'), [list])
  const drafts = list.length - live.length

  const figures = [
    { label: 'Students', value: course?.students_count ?? 0, icon: Users, to: `/courses/${courseId}/students`, hint: 'enrolled' },
    { label: 'Assignments', value: list.length, icon: FileText, to: `/courses/${courseId}/assignments`, hint: drafts ? `${drafts} draft${drafts === 1 ? '' : 's'}` : list.length ? 'all published' : 'none yet' },
    { label: 'To grade', value: course?.pending_grading_count ?? 0, icon: ClipboardCheck, tone: 'warning', emphasis: Boolean(course?.pending_grading_count), hint: 'submissions without a grade' },
    { label: 'Flagged', value: flagged, icon: ShieldAlert, tone: 'danger', emphasis: flagged > 0, hint: 'over the similarity threshold' },
  ]

  return (
    <div className="flex flex-col gap-6">
      <FigureStrip items={figures} loading={!course || q.isPending} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader
            title="Assignment progress"
            description="Submitted and graded out of enrolled students."
            actions={
              canManage && list.length ? (
                <Button asChild size="sm" variant="secondary" icon={Plus}>
                  <Link to={`/assignments/new?course=${courseId}`}>New</Link>
                </Button>
              ) : null
            }
          />
          {q.isPending ? (
            <ListSkeleton rows={3} />
          ) : q.isError ? (
            <ErrorState compact description={errorMessage(q.error)} onRetry={q.refetch} retrying={q.isFetching} />
          ) : !live.length ? (
            <EmptyState
              compact
              icon={FileText}
              title={drafts ? 'Nothing published yet' : 'No assignments yet'}
              description={drafts ? 'Publish a draft to start collecting submissions.' : 'Create an assignment with a rubric, then publish it to students.'}
              action={
                canManage ? (
                  <Button asChild size="sm" icon={Plus}>
                    <Link to={`/assignments/new?course=${courseId}`}>New assignment</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {live.map((a, i) => {
                const c = a.counts ?? {}
                const enrolled = Math.max(c.enrolled ?? 0, 1)
                return (
                  <li key={a.id} className="animate-rise-in" style={staggerStyle(i)}>
                    <Link to={`/assignments/${a.id}`} className="block px-5 py-4 transition-colors hover:bg-surface-hover focus-visible:outline-offset-[-2px]">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="min-w-0 truncate text-sm font-medium text-ink" title={a.title}>{a.title}</span>
                        <span className="flex items-center gap-2">
                          {c.flagged ? (
                            <StatusPill tone="danger" size="sm">
                              {c.flagged} flagged
                            </StatusPill>
                          ) : null}
                          <StatusPill status={assignmentStatusKey(a)} size="sm" />
                        </span>
                      </div>
                      <p className="mt-0.5 text-13 text-ink-subtle">Due {formatShortDateTime(a.due_at)}</p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <ProgressBar value={c.submitted ?? 0} max={enrolled} label="Submitted" valueText={`${c.submitted ?? 0} of ${c.enrolled ?? 0}`} tone="info" size="sm" />
                        <ProgressBar value={c.graded ?? 0} max={Math.max(c.submitted ?? 0, 1)} label="Graded" valueText={`${c.graded ?? 0} of ${c.submitted ?? 0}`} tone="success" size="sm" />
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
        <Card className="self-start">
          <CardHeader title="Course details" />
          <CardBody className="py-2">
            <KeyValueList
              items={[
                { label: 'Teacher', value: course?.teacher?.name },
                { label: 'Term', value: course?.term },
                { label: 'Section', value: course?.section, hidden: !course?.section },
                {
                  label: 'Joining',
                  value: course ? (
                    <StatusPill tone={course.join_enabled && !course.is_archived ? 'success' : 'neutral'} size="sm">
                      {course.is_archived ? 'Closed (archived)' : course.join_enabled ? 'Open with code' : 'Off'}
                    </StatusPill>
                  ) : null,
                },
                { label: 'Created', value: formatDate(course?.created_at) },
              ]}
            />
          </CardBody>
          {course?.description ? (
            <div className="border-t border-line px-5 py-4">
              <Markdown source={course.description} />
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  )
}
