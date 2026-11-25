import { ArrowRight, BookOpen, CalendarClock, CheckCircle2, ClipboardCheck, FileText, ShieldAlert, ShieldCheck, Users } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { dueLabel, formatCount, formatRelative, formatShortDateTime } from '@/core/format'
import { errorMessage } from '@/core/query'
import { PageContainer } from '@/shared/layout/PageContainer'
import { cn } from '@/shared/lib/cn'
import { staggerStyle } from '@/shared/motion'
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  FigureStrip,
  PageHeader,
  ProgressBar,
  ScoreBadge,
  Skeleton,
  StatusPill,
} from '@/shared/ui'
import { useDashboard } from './hooks/useDashboard'

const rowLink =
  'flex min-h-14 items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-offset-[-2px] animate-rise-in'

function ListSkeleton({ rows = 4 }) {
  return (
    <ul className="divide-y divide-line" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-3 px-5 py-3.5">
          <Skeleton className="size-8" rounded="full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <Skeleton className="h-5 w-12" />
        </li>
      ))}
    </ul>
  )
}

function ListFooter({ to, children }) {
  return (
    <div className="border-t border-line px-5 py-2.5">
      <Link to={to} className="inline-flex min-h-9 items-center gap-1.5 rounded-md text-13 font-semibold text-action hover:underline coarse:min-h-11">
        {children}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </div>
  )
}

function NeedsGrading({ block, loading }) {
  const items = block?.items ?? []
  return (
    <Card className="flex flex-col">
      <CardHeader title="Needs grading" icon={ClipboardCheck} description={loading ? ' ' : `${formatCount(block?.count ?? 0)} submissions waiting, oldest first`} />
      {loading ? (
        <ListSkeleton />
      ) : items.length === 0 ? (
        <EmptyState compact tone="success" icon={CheckCircle2} title="All caught up" description="Every submission in your courses has a grade. New ones appear here as students submit." />
      ) : (
        <ul className="flex-1 divide-y divide-line">
          {items.map((s, i) => (
            <li key={s.id}>
              <Link to={`/submissions/${s.id}/grade`} className={rowLink} style={staggerStyle(i)}>
                <Avatar name={s.student.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{s.student.name}</span>
                  <span className="block truncate text-13 text-ink-muted">
                    <span className="font-medium text-ink-subtle">{s.course.code}</span> · {s.assignment.title}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-xs text-ink-subtle">{formatRelative(s.submitted_at)}</span>
                  <span className="flex gap-1">
                    {s.flagged ? <StatusPill status="flagged" size="sm" /> : null}
                    {s.is_late ? <StatusPill status="late" size="sm" /> : null}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function FlaggedList({ block, loading }) {
  const items = block?.items ?? []
  return (
    <Card className="flex flex-col">
      <CardHeader title="Flagged for review" icon={ShieldAlert} description={loading ? ' ' : `${formatCount(block?.count ?? 0)} matches above the threshold, not reviewed yet`} />
      {loading ? (
        <ListSkeleton rows={3} />
      ) : items.length === 0 ? (
        <EmptyState compact tone="success" icon={ShieldCheck} title="Nothing to review" description="High-similarity matches land here until you dismiss or confirm them." />
      ) : (
        <>
          <ul className="flex-1 divide-y divide-line">
            {items.map((m, i) => (
              <li key={m.match_id}>
                <Link to={`/similarity/${m.match_id}`} className={rowLink} style={staggerStyle(i)}>
                  <ScoreBadge score={m.score} threshold={m.score} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">
                      {m.students[0] ?? 'Student'}
                      <span className="px-1.5 text-ink-subtle" aria-label="and">
                        ↔
                      </span>
                      {m.is_reference ? 'Reference document' : (m.students[1] ?? 'Student')}
                    </span>
                    <span className="block truncate text-13 text-ink-muted">
                      <span className="font-medium text-ink-subtle">{m.course.code}</span> · {m.assignment.title}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-13 font-medium text-action sm:inline">Compare</span>
                </Link>
              </li>
            ))}
          </ul>
          <ListFooter to="/review-queue">Open review queue</ListFooter>
        </>
      )}
    </Card>
  )
}

function Deadlines({ items, loading }) {
  return (
    <Card className="flex flex-col">
      <CardHeader title="Upcoming deadlines" icon={CalendarClock} description="Published assignments, soonest first" />
      {loading ? (
        <ListSkeleton rows={3} />
      ) : !items?.length ? (
        <EmptyState compact tone="neutral" icon={CalendarClock} title="No deadlines ahead" description="Publish an assignment from one of your courses to see its progress here." action={<Button asChild size="sm" variant="secondary"><Link to="/courses">Go to courses</Link></Button>} />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((a, i) => {
            const d = dueLabel(a.due_at)
            return (
              <li key={a.id}>
                <Link to={`/assignments/${a.id}/overview`} className={cn(rowLink, 'items-start')} style={staggerStyle(i)}>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-start justify-between gap-3">
                      <span className="truncate text-sm font-medium text-ink" title={a.title}>{a.title}</span>
                      <StatusPill tone={d.tone} size="sm" dot={false}>
                        {d.text}
                      </StatusPill>
                    </span>
                    <span className="mt-0.5 block truncate text-13 text-ink-muted">
                      <span className="font-medium text-ink-subtle">{a.course.code}</span> · {formatShortDateTime(a.due_at)}
                    </span>
                    <ProgressBar
                      className="mt-2.5"
                      size="sm"
                      tone="info"
                      value={a.submitted}
                      max={Math.max(a.enrolled, 1)}
                      label="Submitted"
                      valueText={`${a.submitted} of ${a.enrolled}`}
                    />
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

const ratio = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0)

function CourseProgress({ courses, loading, error, onRetry }) {
  const navigate = useNavigate()
  const columns = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Course',
        cell: ({ row }) => (
          <span className="block min-w-0">
            <span className="block font-medium text-ink">{row.original.code}</span>
            <span className="block truncate text-13 text-ink-muted">{row.original.title}</span>
          </span>
        ),
      },
      { accessorKey: 'students', header: 'Students', meta: { align: 'end' }, cell: ({ getValue }) => formatCount(getValue()) },
      { accessorKey: 'open_assignments', header: 'Open', meta: { align: 'end', hideBelow: '2xl', label: 'Open assignments' }, cell: ({ getValue }) => formatCount(getValue()) },
      { accessorKey: 'submitted', header: 'Submitted', meta: { align: 'end' }, cell: ({ getValue }) => formatCount(getValue()) },
      {
        id: 'graded',
        accessorFn: (r) => ratio(r.graded, r.submitted),
        header: 'Graded',
        meta: { exportValue: (r) => `${r.graded}/${r.submitted}` },
        cell: ({ row }) => (
          <span className="flex min-w-[110px] max-w-[160px] flex-col gap-1">
            <span className="text-13 tabular-nums text-ink">
              {row.original.graded}
              <span className="text-ink-subtle"> / {row.original.submitted}</span>
            </span>
            <ProgressBar value={row.original.graded} max={Math.max(row.original.submitted, 1)} size="sm" tone="action" />
          </span>
        ),
      },
      { accessorKey: 'released', header: 'Released', meta: { align: 'end', hideBelow: '2xl' }, cell: ({ getValue }) => formatCount(getValue()) },
      {
        accessorKey: 'flagged',
        header: 'Flagged',
        meta: { align: 'end' },
        cell: ({ getValue }) => (getValue() ? <span className="font-medium text-danger">{getValue()}</span> : <span className="text-ink-subtle">0</span>),
      },
    ],
    [],
  )
  return (
    <DataTable
      label="Course progress"
      title="Course progress"
      description="Submissions, grading and flags per course"
      total={courses?.length}
      columns={columns}
      data={courses}
      loading={loading}
      error={error}
      onRetry={onRetry}
      viewControls={false}
      skeletonRows={3}
      onRowClick={(c) => navigate(`/courses/${c.id}`)}
      getRowId={(c) => String(c.id)}
      empty={{
        icon: BookOpen,
        title: 'No active courses',
        description: 'Create a course, share its join code and your students appear here.',
        action: (
          <Button asChild size="sm">
            <Link to="/courses">Go to courses</Link>
          </Button>
        ),
      }}
    />
  )
}

/** Teacher home: what needs grading, what needs a decision, what is due, how each course is doing. */
export function TeacherDashboard({ user }) {
  const q = useDashboard()
  const d = q.data
  const loading = q.isPending
  const courses = d?.courses ?? []
  const openAssignments = courses.reduce((s, c) => s + (c.open_assignments ?? 0), 0)
  const students = courses.reduce((s, c) => s + (c.students ?? 0), 0)
  const firstName = (user?.name ?? '').replace(/^(Dr|Prof|Mr|Ms|Mrs)\.?\s+/i, '').split(' ')[0]

  if (q.isError && !d) {
    return (
      <PageContainer>
        <PageHeader title="Dashboard" />
        <Card>
          <ErrorState description={errorMessage(q.error)} onRetry={q.refetch} retrying={q.isFetching} />
        </Card>
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : 'Dashboard'}
        subtitle="Grading, integrity flags and deadlines across your courses."
        actions={
          <Button asChild variant="secondary" icon={FileText}>
            <Link to="/courses">Your courses</Link>
          </Button>
        }
      />
      <FigureStrip
        loading={loading}
        className="mb-6"
        items={[
          { label: 'To grade', value: d?.to_grade?.count ?? 0, icon: ClipboardCheck, hint: 'Submitted, not graded yet', to: d?.to_grade?.items?.[0] ? `/submissions/${d.to_grade.items[0].id}/grade` : undefined },
          {
            label: 'Flagged pending',
            value: d?.flagged_pending?.count ?? 0,
            icon: ShieldAlert,
            tone: 'danger',
            emphasis: (d?.flagged_pending?.count ?? 0) > 0,
            hint: 'Matches awaiting your review',
            to: '/review-queue',
          },
          { label: 'Open assignments', value: openAssignments, icon: FileText, tone: 'info', hint: 'Accepting submissions now' },
          { label: 'Students', value: students, icon: Users, tone: 'success', hint: `Across ${courses.length} active ${courses.length === 1 ? 'course' : 'courses'}` },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <NeedsGrading block={d?.to_grade} loading={loading} />
        <FlaggedList block={d?.flagged_pending} loading={loading} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Deadlines items={d?.upcoming_deadlines} loading={loading} />
        <CourseProgress courses={loading ? undefined : courses} loading={loading} error={q.error ? errorMessage(q.error) : null} onRetry={q.refetch} />
      </div>
    </PageContainer>
  )
}
