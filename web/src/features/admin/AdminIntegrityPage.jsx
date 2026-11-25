import { Archive, CalendarRange, CheckCheck, FileSearch, Info, ShieldAlert, ShieldCheck, ShieldQuestion, XCircle } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { formatCount, formatPercent } from '@/core/format'
import { errorMessage } from '@/core/query'
import { useTermOptions } from '@/features/courses/hooks/useCourses'
import { PageContainer } from '@/shared/layout/PageContainer'
import { cn } from '@/shared/lib/cn'
import { Card, DataTable, ErrorState, FigureStrip, PageHeader, Reveal, ScoreBadge, StatusPill } from '@/shared/ui'
import { useAdminSettings, useIntegrityReport } from './hooks/useAdmin'

const flagTone = (rate) => (rate >= 25 ? 'bg-danger' : rate >= 10 ? 'bg-warning' : 'bg-success')

function FlagRate({ rate, flagged, checked }) {
  if (!checked) return <span className="text-13 text-ink-subtle">Nothing checked</span>
  return (
    <span className="flex items-center justify-end gap-2.5">
      <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-surface-hover sm:block" aria-hidden="true">
        <span className={cn('block h-full rounded-full', flagTone(rate))} style={{ width: `${Math.min(100, rate)}%` }} />
      </span>
      <span className="w-12 text-right font-medium tabular-nums text-ink" title={`${flagged} of ${checked} checked submissions flagged`}>
        {formatPercent(rate)}
      </span>
    </span>
  )
}

function Reviews({ confirmed, dismissed, pending }) {
  const items = [
    { n: confirmed, label: 'confirmed', icon: ShieldAlert, cls: 'text-danger' },
    { n: dismissed, label: 'dismissed', icon: XCircle, cls: 'text-ink-muted' },
    { n: pending, label: 'waiting for review', icon: ShieldQuestion, cls: 'text-warning' },
  ]
  return (
    <span className="flex items-center justify-end gap-3">
      {items.map((i) => (
        <span key={i.label} title={`${i.n} ${i.label}`} className={cn('inline-flex items-center gap-1 tabular-nums', i.n ? i.cls : 'text-ink-subtle')}>
          <i.icon className="size-3.5" aria-hidden="true" />
          {i.n}
          <span className="sr-only"> {i.label}</span>
        </span>
      ))}
    </span>
  )
}

/** Flag rates and review outcomes per course. Server already sorts by flag rate (highest first). */
export default function AdminIntegrityPage() {
  const navigate = useNavigate()
  const [sp, setSp] = useSearchParams()
  const term = sp.get('term') ?? ''
  const archived = sp.get('archived') ?? ''
  const params = useMemo(() => ({ ...(term ? { term } : {}), ...(archived ? { archived } : {}) }), [term, archived])
  const q = useIntegrityReport(params)
  const terms = useTermOptions()
  const settings = useAdminSettings()
  const threshold = settings.data?.values?.default_similarity_threshold ?? 40
  const s = q.data?.summary
  const flaggedCourses = (q.data?.courses ?? []).filter((c) => c.flagged > 0).length
  const setParams = (changes) =>
    setSp(
      (prev) => {
        const next = new URLSearchParams(prev)
        Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
        return next
      },
      { replace: true },
    )

  const columns = useMemo(
    () => [
      {
        id: 'course',
        accessorFn: (r) => r.course.code,
        header: 'Course',
        cell: ({ row }) => {
          const c = row.original.course
          return (
            <span className="block min-w-0">
              <span className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-ink-muted">{c.code}</span>
                {c.is_archived ? <StatusPill status="archived" size="sm" /> : null}
              </span>
              <span className="block truncate font-medium text-ink">{c.title}</span>
              <span className="block truncate text-xs text-ink-subtle">{c.teacher_name}</span>
            </span>
          )
        },
        meta: { exportValue: (r) => r.course.code },
      },
      { id: 'term', accessorFn: (r) => r.course.term, header: 'Term', meta: { hideBelow: 'lg' }, cell: ({ getValue }) => <span className="whitespace-nowrap text-ink-muted">{getValue()}</span> },
      {
        accessorKey: 'checked',
        header: 'Checked',
        meta: { align: 'end', hideBelow: 'md' },
        cell: ({ row }) => (
          <span className="tabular-nums">
            {formatCount(row.original.checked)}
            <span className="text-ink-subtle"> / {formatCount(row.original.submissions)}</span>
          </span>
        ),
      },
      { accessorKey: 'flagged', header: 'Flagged', meta: { align: 'end' }, cell: ({ getValue }) => <span className={cn('tabular-nums', getValue() ? 'font-medium text-ink' : 'text-ink-subtle')}>{formatCount(getValue())}</span> },
      { accessorKey: 'flag_rate', header: 'Flag rate', meta: { align: 'end' }, cell: ({ row }) => <FlagRate rate={row.original.flag_rate} flagged={row.original.flagged} checked={row.original.checked} /> },
      {
        accessorKey: 'average_score',
        header: 'Avg similarity',
        sortingFn: 'basic',
        meta: { align: 'end', hideBelow: 'md', label: 'Average similarity' },
        cell: ({ getValue }) => <ScoreBadge score={getValue()} threshold={threshold} />,
      },
      {
        id: 'reviews',
        accessorFn: (r) => r.pending_review,
        header: 'Reviews',
        meta: { align: 'end', hideBelow: 'lg', label: 'Reviews (confirmed · dismissed · pending)', exportValue: (r) => `${r.confirmed}/${r.dismissed}/${r.pending_review}` },
        cell: ({ row }) => <Reviews confirmed={row.original.confirmed} dismissed={row.original.dismissed} pending={row.original.pending_review} />,
      },
    ],
    [threshold],
  )

  const data = q.data?.courses
  const filtering = Boolean(term || archived)

  return (
    <PageContainer>
      <PageHeader title="Integrity report" subtitle="How often each course's submissions are flagged, and what teachers decided about the matches." />

      {q.isError && !q.data ? (
        <Card>
          <ErrorState description={errorMessage(q.error)} onRetry={q.refetch} retrying={q.isFetching} />
        </Card>
      ) : (
        <>
          <FigureStrip
            loading={q.isPending}
            items={[
              { label: 'Checked', value: s?.checked ?? 0, icon: FileSearch, hint: s ? `of ${formatCount(s.submissions)} submissions` : undefined },
              { label: 'Flagged', value: s?.flagged ?? 0, icon: ShieldAlert, tone: 'danger', hint: s ? `in ${formatCount(flaggedCourses)} of ${formatCount(s.courses)} ${s.courses === 1 ? 'course' : 'courses'}` : undefined },
              { label: 'Flag rate', value: s?.flag_rate ?? 0, decimals: 1, unit: '%', icon: ShieldCheck, tone: (s?.flag_rate ?? 0) >= 25 ? 'danger' : 'action', emphasis: (s?.flag_rate ?? 0) >= 25 },
              { label: 'Waiting for review', value: s?.pending_review ?? 0, icon: ShieldQuestion, tone: 'warning', emphasis: Boolean(s?.pending_review), hint: 'No teacher decision yet' },
              { label: 'Confirmed', value: s?.confirmed ?? 0, icon: CheckCheck, tone: 'danger', hint: s ? `${formatCount(s.dismissed)} dismissed` : undefined },
            ]}
          />

          <Reveal delay={0.05} className="mt-4 flex items-start gap-3 rounded-xl border border-line bg-surface-sunk px-4 py-3 text-13 text-ink-muted">
            <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
            <p>
              <span className="font-medium text-ink">Flag rate</span> is the share of checked submissions whose similarity is at or above their assignment's threshold (default {threshold}%).
              A flag is not a verdict — it asks a teacher to compare the work. <span className="font-medium text-ink">Confirmed</span> and{' '}
              <span className="font-medium text-ink">dismissed</span> count the teacher's decisions on matched pairs.
            </p>
          </Reveal>

          <DataTable
            className="mt-6"
            label="Integrity by course"
            title="By course"
            description="Highest flag rate first. Open a course to see its assignments."
            total={data?.length}
            columns={columns}
            data={data}
            loading={q.isFetching}
            error={q.error ? errorMessage(q.error) : undefined}
            onRetry={q.refetch}
            filters={[
              { id: 'term', label: 'Term', icon: CalendarRange, options: terms, value: term, onChange: (v) => setParams({ term: v }) },
              { id: 'archived', label: 'Archived', icon: Archive, options: [{ value: 'false', label: 'Hide archived courses' }], value: archived, onChange: (v) => setParams({ archived: v }) },
            ]}
            onClearFilters={() => setParams({ term: '', archived: '' })}
            storageKey="admin-integrity"
            exportable="integrity-report"
            pagination="client"
            defaultPageSize={25}
            onRowClick={(r) => navigate(`/courses/${r.course.id}`)}
            empty={{
              icon: ShieldCheck,
              title: filtering ? 'No courses match' : 'No courses yet',
              description: 'Once teachers create courses and students submit, flag rates appear here.',
            }}
            getRowId={(r) => String(r.course.id)}
          />
        </>
      )}
    </PageContainer>
  )
}
