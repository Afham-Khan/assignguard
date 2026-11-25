import { Award, BookOpen, GraduationCap, Hourglass, Percent } from 'lucide-react'
import { Link } from 'react-router'
import { formatDate, formatPercent, formatScore } from '@/core/format'
import { errorMessage } from '@/core/query'
import { percentOf } from '@/features/assignments/assignmentStatus'
import { useMyGrades } from '@/features/submissions/hooks/useSubmissions'
import { PageContainer } from '@/shared/layout/PageContainer'
import { cn } from '@/shared/lib/cn'
import { Badge, Button, Card, EmptyState, ErrorState, FigureStrip, PageHeader, ProgressBar, SkeletonCard, Stagger, StaggerItem, StatusPill, Tooltip } from '@/shared/ui'

const toneFor = (p) => (p === null ? 'action' : p >= 70 ? 'success' : p >= 50 ? 'warning' : 'danger')

/** me/grades row status → pill (graded rows show the score instead). */
const PILL = {
  awaiting: { label: 'Awaiting grade', tone: 'info' },
  missing: { label: 'Missing', tone: 'danger' },
  not_required: { label: 'Not required', tone: 'neutral', tip: 'You joined after this closed' },
  upcoming: { label: 'Not due yet', tone: 'neutral' },
}

function RowPill({ status }) {
  const p = PILL[status] ?? PILL.upcoming
  const pill = (
    <StatusPill tone={p.tone} size="sm">
      {p.label}
    </StatusPill>
  )
  return p.tip ? (
    <Tooltip content={p.tip}>
      <span className="inline-flex">{pill}</span>
    </Tooltip>
  ) : (
    pill
  )
}

function CourseGrades({ course, items, total }) {
  const graded = items.filter((a) => a.status === 'graded')
  const earned = Number(total?.earned ?? 0)
  const possible = Number(total?.possible ?? 0)
  const percent = total?.percent === null || total?.percent === undefined ? null : Number(total.percent)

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
            {graded.length} of {items.length} graded{course.term ? ` · ${course.term}` : ''}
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
        {items.map((a) => {
          const p = percentOf(a.final_score, a.max_points)
          return (
            <li key={a.id}>
              <Link to={`/assignments/${a.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-hover focus-visible:outline-offset-[-2px]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink" title={a.title}>{a.title}</span>
                  <span className="block text-xs text-ink-subtle">Due {formatDate(a.due_at)}</span>
                </span>
                {a.status === 'graded' ? (
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="hidden w-24 sm:block">
                      <ProgressBar value={p ?? 0} size="sm" tone={toneFor(p)} />
                    </span>
                    <span className="w-20 text-right text-sm font-semibold tabular-nums text-ink">{formatScore(a.final_score, a.max_points)}</span>
                  </span>
                ) : (
                  <RowPill status={a.status} />
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

/** Student grades per course from GET /me/grades; archived courses sit under "Past courses". */
export default function GradesPage() {
  const { data, isPending, error, refetch, isFetching } = useMyGrades()
  const groups = data ?? []
  const current = groups.filter((g) => !g.course.is_archived)
  const past = groups.filter((g) => g.course.is_archived)

  const all = groups.flatMap((g) => g.assignments)
  const graded = all.filter((a) => a.status === 'graded')
  const awaiting = all.filter((a) => a.status === 'awaiting').length
  const earned = groups.reduce((s, g) => s + Number(g.total?.earned ?? 0), 0)
  const possible = groups.reduce((s, g) => s + Number(g.total?.possible ?? 0), 0)
  const overall = possible ? (earned / possible) * 100 : null
  const best = graded.reduce((b, a) => {
    const p = percentOf(a.final_score, a.max_points)
    return p !== null && (!b || p > b.p) ? { a, p } : b
  }, null)

  const renderGroup = (g) => (
    <StaggerItem key={g.course.id}>
      {g.assignments.length ? (
        <CourseGrades course={g.course} items={g.assignments} total={g.total} />
      ) : (
        <Card>
          <div className="flex items-center gap-2 border-b border-line px-5 py-4">
            <Badge tone="action" mono>
              {g.course.code}
            </Badge>
            <span className="truncate font-display text-base font-semibold text-ink">{g.course.title}</span>
          </div>
          <EmptyState compact tone="neutral" icon={GraduationCap} title="No assignments yet" description="Grades appear once assignments are published and graded." />
        </Card>
      )}
    </StaggerItem>
  )

  return (
    <PageContainer width="lg">
      <PageHeader title="Grades" subtitle="Released grades for each course. Missing work counts as zero; work awaiting a grade is not counted yet." />
      <FigureStrip
        className="mb-6"
        loading={isPending}
        items={[
          { label: 'Overall', value: overall === null ? '—' : Number(overall.toFixed(1)), decimals: 1, unit: overall === null ? undefined : '%', icon: Percent, hint: 'released grades, missing as zero' },
          { label: 'Graded', value: graded.length, icon: GraduationCap, hint: `of ${all.length} assignments` },
          { label: 'Awaiting grade', value: awaiting, icon: Hourglass, tone: 'info', hint: 'submitted, not released yet' },
          { label: 'Best result', value: best ? Number(best.p.toFixed(1)) : '—', decimals: 1, unit: best ? '%' : undefined, icon: Award, tone: 'success', hint: best ? best.a.title : 'no grades yet' },
        ]}
      />
      {error && !data ? (
        <Card>
          <ErrorState description={errorMessage(error)} onRetry={refetch} retrying={isFetching} />
        </Card>
      ) : isPending ? (
        <div className="flex flex-col gap-6">
          <SkeletonCard lines={4} icon={false} />
          <SkeletonCard lines={3} icon={false} />
        </div>
      ) : !groups.length ? (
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
        <>
          {current.length ? <Stagger className={cn('flex flex-col gap-6')}>{current.map(renderGroup)}</Stagger> : null}
          {past.length ? (
            <section aria-labelledby="past-courses" className={cn(current.length && 'mt-10')}>
              <h2 id="past-courses" className="mb-3 font-display text-base font-semibold text-ink">
                Past courses
              </h2>
              <Stagger className="flex flex-col gap-6">{past.map(renderGroup)}</Stagger>
            </section>
          ) : null}
        </>
      )}
    </PageContainer>
  )
}
