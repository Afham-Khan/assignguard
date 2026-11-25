import { Activity, ArrowRight, BookOpen, CheckCircle2, FileStack, GraduationCap, Percent, RefreshCw, ScanSearch, ScrollText, ShieldAlert, UserRound } from 'lucide-react'
import { Link } from 'react-router'
import { formatCount, formatDate, formatPercent, formatRelative } from '@/core/format'
import { errorMessage } from '@/core/query'
import { PageContainer } from '@/shared/layout/PageContainer'
import { useNow } from '@/shared/lib/useNow'
import { cn } from '@/shared/lib/cn'
import { Button, Card, CardHeader, CopyButton, EmptyState, ErrorState, FigureStrip, IconButton, IconTile, PageHeader, Reveal, Skeleton, StatusPill } from '@/shared/ui'
import { ActivityList } from './components/ActivityList'
import { SubmissionsChart } from './components/SubmissionsChart'
import { useAdminOverview } from './hooks/useAdmin'

const STATUS_BARS = [
  { key: 'published', label: 'Published', hint: 'Open to students', bar: 'bg-success' },
  { key: 'draft', label: 'Draft', hint: 'Only teachers see these', bar: 'bg-line-strong' },
  { key: 'closed', label: 'Closed', hint: 'No longer accepting work', bar: 'bg-ink-subtle' },
]

function AssignmentsByStatus({ counts, loading }) {
  const total = STATUS_BARS.reduce((n, s) => n + (counts?.[s.key] ?? 0), 0)
  return (
    <Card className="flex h-full flex-col">
      <CardHeader title="Assignments" description={loading ? 'Loading…' : `${formatCount(total)} across every course`} />
      <div className="flex flex-1 flex-col gap-4 px-5 py-4">
        {loading ? (
          <>
            <Skeleton className="h-2.5 w-full" rounded="full" />
            {STATUS_BARS.map((s) => (
              <Skeleton key={s.key} className="h-9 w-full" />
            ))}
          </>
        ) : total === 0 ? (
          <p className="py-6 text-center text-sm text-ink-muted">No assignments yet. Teachers create them inside their courses.</p>
        ) : (
          <>
            <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-surface-hover" aria-hidden="true">
              {STATUS_BARS.map((s) =>
                counts[s.key] ? <span key={s.key} className={cn('h-full transition-[width] duration-500 ease-out first:rounded-l-full last:rounded-r-full', s.bar)} style={{ width: `${(counts[s.key] / total) * 100}%` }} /> : null,
              )}
            </div>
            <ul className="flex flex-col divide-y divide-line">
              {STATUS_BARS.map((s) => (
                <li key={s.key} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-sm', s.bar)} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">{s.label}</span>
                    <span className="block text-xs text-ink-subtle">{s.hint}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-base font-semibold tabular-nums text-ink">{formatCount(counts[s.key] ?? 0)}</span>
                    <span className="block text-xs tabular-nums text-ink-subtle">{formatPercent(((counts[s.key] ?? 0) / total) * 100, 0)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Card>
  )
}

const HEALTH = [
  {
    key: 'waiting_jobs',
    label: 'Jobs waiting',
    hint: 'Emails, notifications and similarity checks in the queue',
    tone: 'warning',
    guide: 'Jobs have waited more than two minutes, so the queue worker is not running. Start it on the server:',
    command: 'php artisan queue:work',
  },
  {
    key: 'failed_jobs',
    label: 'Failed jobs',
    hint: 'Jobs that errored and stopped retrying',
    tone: 'danger',
    guide: 'Check the error, fix the cause, then retry them:',
    command: 'php artisan queue:retry all',
  },
  {
    key: 'similarity_pending',
    label: 'Similarity checks pending',
    hint: 'Submissions waiting for their similarity report',
    tone: 'warning',
    guide: 'Reports appear once the queue worker processes these submissions.',
  },
]

const waited = (s) => (s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`)

/** Waiting work is only a problem once the queue is stale (oldest job > 120 s, per the API); failures always are. */
function SystemHealth({ queue, loading, updatedAt, onRefresh, refreshing }) {
  const now = useNow(30_000)
  const stale = Boolean(queue?.stale)
  const isIssue = (h) => (queue?.[h.key] ?? 0) > 0 && (h.key === 'failed_jobs' || stale)
  const issues = HEALTH.filter(isIssue)
  const failing = (queue?.failed_jobs ?? 0) > 0
  const busy = HEALTH.some((h) => (queue?.[h.key] ?? 0) > 0)
  const oldest = queue?.oldest_waiting_seconds
  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title="System health"
        description={updatedAt ? `Checked ${formatRelative(new Date(updatedAt), now)}` : 'Background work'}
        actions={<IconButton icon={RefreshCw} label="Check again" size="sm" onClick={onRefresh} className={cn(refreshing && '[&>svg]:animate-spin')} />}
      />
      <div className="flex flex-1 flex-col gap-3 px-5 py-4">
        {loading ? (
          HEALTH.map((h) => <Skeleton key={h.key} className="h-11 w-full" />)
        ) : (
          <>
            <div className="flex items-center gap-3">
              <IconTile icon={issues.length ? (failing ? ShieldAlert : Activity) : busy ? Activity : CheckCircle2} tone={issues.length ? (failing ? 'danger' : 'warning') : busy ? 'info' : 'success'} size="sm" />
              <p className="text-sm font-medium text-ink">
                {failing ? 'Some background jobs failed' : stale ? 'The queue worker is not running' : busy ? 'Background work in progress' : 'All clear — nothing waiting'}
              </p>
            </div>
            <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
              {HEALTH.map((h) => {
                const n = queue?.[h.key] ?? 0
                return (
                  <li key={h.key} className="flex items-center gap-3 px-3.5 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-ink">{h.label}</span>
                      <span className="block text-xs text-ink-subtle">
                        {h.hint}
                        {h.key === 'waiting_jobs' && n > 0 && oldest !== null && oldest !== undefined ? ` · oldest ${waited(oldest)}` : ''}
                      </span>
                    </span>
                    <StatusPill tone={n > 0 ? (isIssue(h) ? h.tone : 'info') : 'success'} size="sm">
                      {formatCount(n)}
                    </StatusPill>
                  </li>
                )
              })}
            </ul>
            {issues.map((h) => (
              <div key={h.key} className="rounded-lg bg-surface-sunk px-3.5 py-3 text-13 text-ink-muted">
                <p>
                  <span className="font-medium text-ink">{h.label}: </span>
                  {h.guide}
                </p>
                {h.command ? (
                  <div className="mt-2 flex items-center gap-2 rounded-md bg-surface py-1 pl-3 pr-1 ring-1 ring-line">
                    <code className="min-w-0 flex-1 truncate font-mono text-xs text-ink">{h.command}</code>
                    <CopyButton value={h.command} label="Copy command" />
                  </div>
                ) : null}
              </div>
            ))}
          </>
        )}
      </div>
    </Card>
  )
}

export default function AdminOverviewPage() {
  const q = useAdminOverview()
  const d = q.data
  const loading = q.isPending
  const series = d?.submissions_per_day ?? []
  const total30 = series.reduce((n, p) => n + p.count, 0)
  const busiest = series.reduce((best, p) => (p.count > (best?.count ?? 0) ? p : best), null)
  const sim = d?.similarity
  const roles = d?.users_by_role

  if (q.isError && !d) {
    return (
      <PageContainer>
        <PageHeader title="Overview" subtitle="Platform activity, people and integrity at a glance." />
        <Card>
          <ErrorState description={errorMessage(q.error)} onRetry={q.refetch} retrying={q.isFetching} />
        </Card>
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <PageHeader
        title="Overview"
        subtitle="Platform activity, people and integrity at a glance."
        actions={
          <Button variant="secondary" icon={UserRound} asChild>
            <Link to="/admin/users">Manage users</Link>
          </Button>
        }
      />

      <FigureStrip
        loading={loading}
        items={[
          { label: 'Students', value: roles?.student.total ?? 0, icon: GraduationCap, to: '/admin/users?role=student', hint: roles ? `${formatCount(roles.student.active)} active` : undefined },
          { label: 'Teachers', value: roles?.teacher.total ?? 0, icon: UserRound, to: '/admin/users?role=teacher', hint: roles ? `${formatCount(roles.teacher.active)} active` : undefined },
          { label: 'Courses', value: d?.courses.active ?? 0, icon: BookOpen, to: '/admin/courses', hint: d ? `Active · ${formatCount(d.courses.archived)} archived` : undefined },
          { label: 'Submissions', value: total30, icon: FileStack, hint: 'Last 30 days' },
          {
            label: 'Flag rate',
            value: sim?.flag_rate ?? 0,
            decimals: 1,
            unit: '%',
            icon: ShieldAlert,
            tone: (sim?.flag_rate ?? 0) >= 25 ? 'danger' : 'action',
            to: '/admin/integrity',
            hint: sim ? `${formatCount(sim.flagged)} of ${formatCount(sim.checked)} checked` : undefined,
          },
          {
            label: 'Avg similarity',
            value: sim?.average_score ?? 0,
            decimals: 1,
            unit: '%',
            icon: Percent,
            hint: sim?.average_score === null ? 'Nothing checked yet' : 'Across checked work',
          },
        ]}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Reveal delay={0.05} className="min-w-0 lg:col-span-2">
          <Card className="h-full">
            <CardHeader
              icon={ScanSearch}
              title="Submissions per day"
              description={
                loading
                  ? 'Last 30 days'
                  : total30
                    ? `${formatCount(total30)} in the last 30 days · busiest ${formatDate(busiest?.date, 'd MMM')} (${formatCount(busiest?.count)})`
                    : 'No submissions in the last 30 days'
              }
            />
            <div className="px-3 pb-3 pt-4 sm:px-4">{loading ? <Skeleton className="mx-2 h-[220px]" /> : <SubmissionsChart data={series} />}</div>
          </Card>
        </Reveal>
        <Reveal delay={0.08} className="min-w-0">
          <AssignmentsByStatus counts={d?.assignments_by_status} loading={loading} />
        </Reveal>

        <Reveal delay={0.1} className="min-w-0 lg:col-span-2">
          <Card className="h-full">
            <CardHeader
              icon={ScrollText}
              title="Recent activity"
              description="The last ten things that happened"
              actions={
                <Button variant="ghost" size="sm" iconEnd={ArrowRight} asChild>
                  <Link to="/admin/audit">View audit log</Link>
                </Button>
              }
            />
            {!loading && !d?.recent_audit_events?.length ? (
              <EmptyState compact tone="neutral" icon={ScrollText} title="No activity yet" description="Sign-ins, course changes and grading will show up here." />
            ) : (
              <ActivityList events={d?.recent_audit_events ?? []} loading={loading} />
            )}
          </Card>
        </Reveal>
        <Reveal delay={0.12} className="min-w-0">
          <SystemHealth queue={d?.queue} loading={loading} updatedAt={q.dataUpdatedAt} onRefresh={() => q.refetch()} refreshing={q.isFetching} />
        </Reveal>
      </div>
    </PageContainer>
  )
}
