import { Award, BookOpen, GraduationCap, Hourglass, Percent } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { formatDate, formatPercent, formatScore } from '@/core/format'
import { errorMessage } from '@/core/query'
import { studentStatus } from '@/features/assignments/assignmentStatus'
import { useStudentAssignments } from '@/features/assignments/hooks/useAssignments'
import { PageContainer } from '@/shared/layout/PageContainer'
import { cn } from '@/shared/lib/cn'
import { Badge, Button, Card, EmptyState, ErrorState, FigureStrip, PageHeader, ProgressBar, SkeletonCard, Stagger, StaggerItem, StatusPill } from '@/shared/ui'

const toneFor = (p) => (p === null ? 'action' : p >= 70 ? 'success' : p >= 50 ? 'warning' : 'danger')

function CourseGrades({ course, items }) {
  const graded = items.filter((i) => i.status.key === 'graded')
  const earned = graded.reduce((s, i) => s + Number(i.status.score), 0)
  const possible = graded.reduce((s, i) => s + Number(i.a.max_points || 0), 0)
  const percent = possible > 0 ? (earned / possible) * 100 : null

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="action" mono>
              {course.code}
            </Badge>
            <Link to={`/courses/${course.id}`} className="min-w-0 truncate font-display text-base font-semibold text-ink hover:text-action coarse:-my-2.5 coarse:py-2.5">
              {course.title}
            </Link>
          </div>
          <p className="mt-1 text-13 text-ink-muted">
            {graded.length} of {items.length} graded · {course.teacher?.name}
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-2xl font-semibold tabular-nums text-ink">{percent === null ? '—' : formatPercent(percent)}</p>
          <p className="text-xs text-ink-subtle">{possible ? `${formatScore(earned)} of ${formatScore(possible)} points` : 'No grades released yet'}</p>
        </div>
      </div>
      <div className="px-5 pt-4">
        <ProgressBar value={percent ?? 0} label="Course total so far" valueText={percent === null ? '—' : formatPercent(percent)} tone={toneFor(percent)} />
      </div>
      <ul className="mt-3 divide-y divide-line border-t border-line">
        {items.map(({ a, status }) => {
          const p = status.percent
          return (
            <li key={a.id}>
              <Link to={`/assignments/${a.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-hover focus-visible:outline-offset-[-2px]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{a.title}</span>
                  <span className="block text-xs text-ink-subtle">Due {formatDate(a.due_at)}</span>
                </span>
                {status.key === 'graded' ? (
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="hidden w-24 sm:block">
                      <ProgressBar value={p ?? 0} size="sm" tone={toneFor(p)} />
                    </span>
                    <span className="w-20 text-right text-sm font-semibold tabular-nums text-ink">{formatScore(status.score, a.max_points)}</span>
                  </span>
                ) : (
                  <StatusPill tone={status.key === 'missing' ? 'danger' : status.key === 'not_submitted' ? 'neutral' : 'info'} size="sm">
                    {status.key === 'submitted' || status.key === 'late' ? 'Awaiting grade' : status.label}
                  </StatusPill>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

/** Student grades per course, derived from assignments with released grades (no student gradebook endpoint). */
export default function GradesPage() {
  const { courses, assignments, isPending, error, refetch, isFetching } = useStudentAssignments()

  const byCourse = useMemo(() => {
    const map = new Map(courses.map((c) => [c.id, []]))
    assignments.forEach((a) => {
      if (!map.has(a.course_id)) map.set(a.course_id, [])
      map.get(a.course_id).push({ a, status: studentStatus(a) })
    })
    return map
  }, [courses, assignments])

  const all = [...byCourse.values()].flat()
  const graded = all.filter((i) => i.status.key === 'graded')
  const awaiting = all.filter((i) => i.status.key === 'submitted' || i.status.key === 'late').length
  const earned = graded.reduce((s, i) => s + Number(i.status.score), 0)
  const possible = graded.reduce((s, i) => s + Number(i.a.max_points || 0), 0)
  const overall = possible ? (earned / possible) * 100 : null
  const best = graded.reduce((b, i) => (i.status.percent !== null && (!b || i.status.percent > b.status.percent) ? i : b), null)

  return (
    <PageContainer width="lg">
      <PageHeader title="Grades" subtitle="Released grades for each course. Totals count only work that has been graded." />
      <FigureStrip
        className="mb-6"
        loading={isPending}
        items={[
          { label: 'Overall', value: overall === null ? '—' : Number(overall.toFixed(1)), decimals: 1, unit: overall === null ? undefined : '%', icon: Percent, hint: 'across released grades' },
          { label: 'Graded', value: graded.length, icon: GraduationCap, hint: `of ${all.length} assignments` },
          { label: 'Awaiting grade', value: awaiting, icon: Hourglass, tone: 'info', hint: 'submitted, not released yet' },
          { label: 'Best result', value: best ? Number(best.status.percent.toFixed(1)) : '—', decimals: 1, unit: best ? '%' : undefined, icon: Award, tone: 'success', hint: best ? best.a.title : 'no grades yet' },
        ]}
      />
      {error && !assignments.length ? (
        <Card>
          <ErrorState description={errorMessage(error)} onRetry={refetch} retrying={isFetching} />
        </Card>
      ) : isPending ? (
        <div className="flex flex-col gap-6">
          <SkeletonCard lines={4} icon={false} />
          <SkeletonCard lines={3} icon={false} />
        </div>
      ) : !courses.length ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="No courses yet"
            description="Join a course with your teacher's code. Grades show up here once they are released."
            action={
              <Button asChild>
                <Link to="/courses">Go to courses</Link>
              </Button>
            }
          />
        </Card>
      ) : (
        <Stagger className={cn('flex flex-col gap-6')}>
          {courses.map((c) => (
            <StaggerItem key={c.id}>
              {(byCourse.get(c.id) ?? []).length ? (
                <CourseGrades course={c} items={byCourse.get(c.id)} />
              ) : (
                <Card>
                  <div className="flex items-center gap-2 border-b border-line px-5 py-4">
                    <Badge tone="action" mono>
                      {c.code}
                    </Badge>
                    <span className="truncate font-display text-base font-semibold text-ink">{c.title}</span>
                  </div>
                  <EmptyState compact tone="neutral" icon={GraduationCap} title="No assignments yet" description="Grades appear once assignments are published and graded." />
                </Card>
              )}
            </StaggerItem>
          ))}
        </Stagger>
      )}
    </PageContainer>
  )
}
