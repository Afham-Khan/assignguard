import { ArrowRight, BookOpen, CalendarClock, CheckCircle2, FileCheck2, GraduationCap, KeyRound, Percent, ReceiptText } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useMe } from '@/core/auth'
import { formatDate, formatPercent, formatScore, formatSmartDate, toDate } from '@/core/format'
import { errorMessage } from '@/core/query'
import { deadlineFor, studentStatus } from '@/features/assignments/assignmentStatus'
import { useStudentAssignments } from '@/features/assignments/hooks/useAssignments'
import { JoinCourseDialog } from '@/features/courses/components/JoinCourseDialog'
import { ReceiptSheet } from '@/features/submissions/components/ReceiptSheet'
import { PageContainer } from '@/shared/layout/PageContainer'
import { useNow } from '@/shared/lib/useNow'
import { Badge, Button, Card, CardHeader, CopyButton, EmptyState, ErrorState, FigureStrip, PageHeader, Skeleton, StatusPill, staggerStyle } from '@/shared/ui'
import { useDashboard } from './hooks/useDashboard'

const greeting = (d) => {
  const h = d.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/** Payload empty (endpoint not built) → derive the same shape from courses + assignments. */
function useStudentHome() {
  const dash = useDashboard()
  const hasPayload = Boolean(dash.data && dash.data.role === 'student')
  const fallback = useStudentAssignments({ enabled: dash.isSuccess && !hasPayload })

  const derived = useMemo(() => {
    if (hasPayload || !dash.isSuccess) return null
    const list = fallback.assignments
    const open = list.filter((a) => a.is_open).sort((x, y) => (x.due_at ?? '').localeCompare(y.due_at ?? ''))
    const graded = list.filter((a) => studentStatus(a).key === 'graded')
    const pcts = graded.map((a) => studentStatus(a).percent).filter((p) => p !== null)
    return {
      stats: {
        courses: fallback.courses.length,
        submitted: list.filter((a) => a.my_submission?.attempts > 0).length,
        average: pcts.length ? pcts.reduce((s, p) => s + p, 0) / pcts.length : null,
        upcoming_count: open.filter((a) => !(a.my_submission?.attempts > 0)).length,
      },
      due_soon: open.slice(0, 5).map((a) => ({ ...a, course: a.course, submitted: a.my_submission?.attempts > 0, is_late_window: a.is_past_due })),
      recent_grades: graded
        .sort((x, y) => (y.my_submission?.grade?.released_at ?? '').localeCompare(x.my_submission?.grade?.released_at ?? ''))
        .slice(0, 5)
        .map((a) => ({
          submission_id: a.my_submission.id,
          assignment: { id: a.id, title: a.title },
          course: a.course,
          final_score: a.my_submission.grade.final_score,
          max_points: a.max_points,
          released_at: a.my_submission.grade.released_at,
        })),
      recent_receipts: [],
    }
  }, [hasPayload, dash.isSuccess, fallback.assignments, fallback.courses])

  return {
    data: hasPayload ? dash.data : derived,
    isPending: dash.isPending || (!hasPayload && dash.isSuccess && fallback.isPending),
    error: dash.error ?? (hasPayload ? null : fallback.error),
    refetch: () => (dash.error ? dash.refetch() : fallback.refetch()),
    isFetching: dash.isFetching || fallback.isFetching,
  }
}

function RowsSkeleton({ rows = 4 }) {
  return (
    <ul className="divide-y divide-line" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-3 px-5 py-3.5">
          <div className="flex-1">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="mt-2 h-3 w-1/4" />
          </div>
          <Skeleton className="h-5 w-20 rounded-full" />
        </li>
      ))}
    </ul>
  )
}

export function StudentDashboard() {
  const { user } = useMe()
  const now = useNow(60_000)
  const [joining, setJoining] = useState(false)
  const [receiptFor, setReceiptFor] = useState(null)
  const home = useStudentHome()
  const d = home.data
  const stats = d?.stats ?? {}
  const firstName = (user?.name ?? '').split(' ')[0]
  const weekAhead = (d?.due_soon ?? []).filter((a) => {
    const due = toDate(a.due_at)
    return !a.submitted && due && due.getTime() - now.getTime() < 7 * 86_400_000
  }).length

  if (home.error && !d)
    return (
      <PageContainer>
        <PageHeader title={`${greeting(now)}${firstName ? `, ${firstName}` : ''}`} />
        <Card>
          <ErrorState description={errorMessage(home.error)} onRetry={home.refetch} retrying={home.isFetching} />
        </Card>
      </PageContainer>
    )

  const noCourses = !home.isPending && stats.courses === 0

  return (
    <PageContainer>
      <PageHeader
        title={`${greeting(now)}${firstName ? `, ${firstName}` : ''}`}
        subtitle={formatDate(now.toISOString(), 'EEEE d MMMM')}
        actions={
          <Button variant="secondary" icon={KeyRound} onClick={() => setJoining(true)}>
            Join a course
          </Button>
        }
      />

      {noCourses ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="Start by joining your first course"
            description="Your teacher shares an 8-character join code. Once you join, assignments, deadlines and grades appear here."
            action={
              <Button icon={KeyRound} onClick={() => setJoining(true)}>
                Join with a code
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <FigureStrip
            className="mb-6"
            loading={home.isPending}
            items={[
              { label: 'Courses', value: stats.courses ?? 0, icon: BookOpen, to: '/courses', hint: 'enrolled this term' },
              { label: 'Due this week', value: weekAhead, icon: CalendarClock, tone: 'warning', emphasis: weekAhead > 0, hint: `${stats.upcoming_count ?? 0} open to submit in total` },
              { label: 'Submitted', value: stats.submitted ?? 0, icon: FileCheck2, to: '/my-submissions', hint: 'assignments handed in' },
              {
                label: 'Average grade',
                value: stats.average === null || stats.average === undefined ? '—' : Number(stats.average),
                decimals: 1,
                unit: stats.average === null || stats.average === undefined ? undefined : '%',
                icon: Percent,
                tone: 'success',
                to: '/grades',
                hint: stats.average === null || stats.average === undefined ? 'no grades released yet' : 'across released grades',
              },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <Card className="self-start">
              <CardHeader
                title="Due soon"
                icon={CalendarClock}
                description="Open assignments, nearest deadline first."
                actions={
                  <Button asChild variant="ghost" size="sm" iconEnd={ArrowRight}>
                    <Link to="/my-submissions">All</Link>
                  </Button>
                }
              />
              {home.isPending ? (
                <RowsSkeleton />
              ) : !d?.due_soon?.length ? (
                <EmptyState compact icon={CheckCircle2} tone="success" title="Nothing due right now" description="New assignments appear here as soon as your teachers publish them." />
              ) : (
                <ul className="divide-y divide-line">
                  {d.due_soon.map((a, i) => {
                    const due = deadlineFor({ ...a, is_open: true }, now)
                    return (
                      <li key={a.id} className="animate-rise-in" style={staggerStyle(i)}>
                        <Link to={`/assignments/${a.id}`} className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-surface-hover focus-visible:outline-offset-[-2px]">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-ink">{a.title}</span>
                            <span className="mt-0.5 block truncate text-13 text-ink-subtle">
                              <span className="font-mono">{a.course?.code}</span> · Due {formatSmartDate(a.due_at, now)}
                            </span>
                          </span>
                          <span className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center">
                            {a.submitted ? (
                              <StatusPill tone="success" size="sm">
                                Submitted
                              </StatusPill>
                            ) : (
                              <StatusPill tone={due.tone} size="sm">
                                {due.text}
                              </StatusPill>
                            )}
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>

            <div className="flex min-w-0 flex-col gap-6">
              <Card>
                <CardHeader
                  title="Recent grades"
                  icon={GraduationCap}
                  actions={
                    <Button asChild variant="ghost" size="sm" iconEnd={ArrowRight}>
                      <Link to="/grades">Grades</Link>
                    </Button>
                  }
                />
                {home.isPending ? (
                  <RowsSkeleton rows={3} />
                ) : !d?.recent_grades?.length ? (
                  <EmptyState compact icon={GraduationCap} tone="neutral" title="No grades yet" description="You'll be notified when a teacher releases a grade." />
                ) : (
                  <ul className="divide-y divide-line">
                    {d.recent_grades.map((g) => {
                      const p = g.max_points > 0 && g.final_score !== null ? (g.final_score / g.max_points) * 100 : null
                      return (
                        <li key={g.submission_id}>
                          <Link to={`/assignments/${g.assignment.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-hover focus-visible:outline-offset-[-2px]">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-ink">{g.assignment.title}</span>
                              <span className="block text-xs text-ink-subtle">
                                <span className="font-mono">{g.course?.code}</span> · {formatSmartDate(g.released_at, now)}
                              </span>
                            </span>
                            <span className="shrink-0 text-right">
                              <span className="block text-sm font-semibold tabular-nums text-ink">{formatScore(g.final_score, g.max_points)}</span>
                              <span className="block text-xs tabular-nums text-ink-subtle">{formatPercent(p)}</span>
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>

              <Card>
                <CardHeader title="Recent receipts" icon={ReceiptText} description="Proof of every upload." />
                {home.isPending ? (
                  <RowsSkeleton rows={3} />
                ) : !d?.recent_receipts?.length ? (
                  <EmptyState compact icon={ReceiptText} tone="neutral" title="No receipts yet" description="Each file you submit gets a receipt code and a SHA-256 fingerprint." />
                ) : (
                  <ul className="divide-y divide-line">
                    {d.recent_receipts.map((r) => (
                      <li key={r.version_id} className="flex items-center gap-2 px-5 py-2.5">
                        <button
                          type="button"
                          onClick={() => setReceiptFor(r.version_id)}
                          className="min-w-0 flex-1 rounded-md py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                        >
                          <span className="flex items-center gap-2">
                            <span className="font-mono text-13 font-semibold text-action">{r.receipt_code}</span>
                            <Badge size="sm">v{r.version_no}</Badge>
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-ink-subtle">
                            {r.assignment.title} · {formatSmartDate(r.submitted_at, now)}
                          </span>
                        </button>
                        <CopyButton value={r.receipt_code} label="Copy receipt code" />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
      <JoinCourseDialog open={joining} onOpenChange={setJoining} />
      <ReceiptSheet open={receiptFor !== null} onOpenChange={(o) => !o && setReceiptFor(null)} versionId={receiptFor} />
    </PageContainer>
  )
}
