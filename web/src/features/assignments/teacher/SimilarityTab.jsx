import { BookMarked, CheckCircle2, Gauge, RefreshCw, ScanSearch, ShieldAlert, ShieldCheck, SlidersHorizontal, TrendingUp } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { formatPercent, formatSmartDate } from '@/core/format'
import { errorMessage } from '@/core/query'
import { useRecheck, useSimilarityPairs } from '@/features/similarity/hooks/useSimilarity'
import { Alert, Avatar, Button, Card, CardBody, CardHeader, DataTable, ErrorState, FigureStrip, ScoreBadge, Skeleton, StatusPill, useTableState } from '@/shared/ui'
import { DistributionChart } from './LazyDistributionChart'
import { similarityBuckets } from './charts'
import { BandLegend } from './OverviewTab'

const REVIEW_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'dismissed', label: 'Dismissed' },
]

/** "Ayesha ↔ Fatima" or "Ayesha ↔ Reference: Past solution". Shared with the review queue. */
export function PairCell({ match }) {
  const a = match.submission_a?.student
  const b = match.submission_b?.student
  const ref = match.reference?.title
  const side = (s, fallback) =>
    s ? (
      <span className="flex min-w-0 items-center gap-2">
        <Avatar name={s.name} size="xs" />
        <span className="min-w-0">
          <span className="block truncate font-medium text-ink">{s.name}</span>
          <span className="block truncate font-mono text-2xs text-ink-subtle">{s.student_no}</span>
        </span>
      </span>
    ) : (
      <span className="flex min-w-0 items-center gap-2">
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-info-soft text-info">
          <BookMarked className="size-3.5" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium text-ink">{fallback}</span>
          <span className="block text-2xs text-ink-subtle">Reference document</span>
        </span>
      </span>
    )
  return (
    <span className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
      {side(a, ref ?? 'Reference')}
      <span className="text-ink-subtle" aria-label="matched with">
        ↔
      </span>
      {side(b, ref ?? 'Reference')}
    </span>
  )
}

export function ReviewCell({ match }) {
  return (
    <span className="flex flex-col items-start gap-0.5">
      <StatusPill status={match.review_status} size="sm" />
      {match.reviewer ? <span className="truncate text-xs text-ink-subtle">{match.reviewer.name}</span> : null}
    </span>
  )
}

/** Teacher: summary of every comparison for one assignment, the distribution, re-check, and every matched pair. */
export function SimilarityTab({ assignment: a, canManage }) {
  const navigate = useNavigate()
  const t = useTableState({ prefix: 'p_', filters: ['review_status', 'min_score'], defaultSort: { id: 'score', desc: true } })
  const params = useMemo(
    () => ({
      page: t.params.page,
      per_page: t.params.per_page,
      search: t.params.search,
      sort: t.params.sort,
      direction: t.params.direction,
      review_status: t.filters.review_status?.[0],
      min_score: t.filters.min_score?.[0],
    }),
    [t.params, t.filters],
  )
  const q = useSimilarityPairs(a.id, params)
  const recheck = useRecheck(a.id)
  const meta = q.data?.meta
  const sum = meta?.summary
  const threshold = meta?.assignment?.similarity_threshold ?? a.similarity_threshold ?? 40
  const loading = q.isPending

  const columns = useMemo(
    () => [
      { id: 'pair', header: 'Pair', enableSorting: false, meta: { className: 'min-w-[300px]', exportValue: (m) => `${m.submission_a?.student?.name ?? m.reference?.title} / ${m.submission_b?.student?.name ?? m.reference?.title}` }, cell: ({ row }) => <PairCell match={row.original} /> },
      { id: 'score', accessorKey: 'score', header: 'Score', meta: { align: 'end' }, cell: ({ row }) => <ScoreBadge score={row.original.score} threshold={threshold} /> },
      {
        id: 'coverage',
        header: 'Coverage A / B',
        enableSorting: false,
        meta: { align: 'end', hideBelow: 'lg', exportValue: (m) => `${m.a_coverage}/${m.b_coverage}` },
        cell: ({ row }) => (
          <span className="text-ink-muted">
            {formatPercent(row.original.a_coverage)} <span className="text-ink-subtle">/</span> {formatPercent(row.original.b_coverage)}
          </span>
        ),
      },
      { id: 'shared', accessorKey: 'shared_fingerprints', header: 'Shared', enableSorting: false, meta: { align: 'end', hideBelow: 'xl', label: 'Shared fingerprints' }, cell: ({ getValue }) => <span className="text-ink-muted">{getValue()}</span> },
      { id: 'review', header: 'Review', enableSorting: false, meta: { exportValue: (m) => m.review_status }, cell: ({ row }) => <ReviewCell match={row.original} /> },
      { id: 'created_at', accessorKey: 'created_at', header: 'Found', meta: { hideBelow: 'md' }, cell: ({ getValue }) => <span className="whitespace-nowrap text-ink-muted">{formatSmartDate(getValue())}</span> },
    ],
    [threshold],
  )

  const doRecheck = () =>
    recheck.mutate(undefined, {
      onSuccess: () => toast.success('Re-check queued', { description: 'Scores update in a minute or two. This page refreshes shortly.' }),
      onError: (e) => toast.error(e.message),
    })

  if (q.isError && !q.data) {
    return (
      <Card>
        <ErrorState description={errorMessage(q.error)} onRetry={q.refetch} retrying={q.isFetching} />
      </Card>
    )
  }

  const enabled = meta?.assignment?.similarity_enabled ?? a.similarity_enabled
  const minOptions = [...new Set([25, threshold, 50, 75])].sort((x, y) => x - y).map((v) => ({ value: String(v), label: `${v}% or more`, hint: v === threshold ? 'Flag threshold' : undefined }))

  return (
    <div className="space-y-6">
      {!enabled ? (
        <Alert
          tone="warning"
          title="Similarity checks are off for this assignment"
          action={
            canManage ? (
              <Button asChild size="sm" variant="secondary">
                <Link to={`/assignments/${a.id}/edit#integrity`}>Turn on</Link>
              </Button>
            ) : null
          }
        >
          New submissions are not compared. Turn checks on, then re-check to compare what is already here.
        </Alert>
      ) : null}

      <FigureStrip
        loading={loading}
        items={[
          { label: 'Checked', value: sum?.checked ?? 0, unit: `/ ${sum?.total ?? 0}`, icon: ShieldCheck, tone: 'success', hint: sum?.pending ? `${sum.pending} still checking` : sum?.failed || sum?.skipped ? `${sum.failed} failed · ${sum.skipped} skipped` : 'All submissions compared' },
          { label: 'Flagged', value: sum?.flagged ?? 0, icon: ShieldAlert, tone: 'danger', emphasis: (sum?.flagged ?? 0) > 0, hint: `At or above ${threshold}%` },
          { label: 'Highest', value: sum?.max_score ?? '—', decimals: 1, unit: sum?.max_score !== null && sum?.max_score !== undefined ? '%' : undefined, icon: TrendingUp, tone: 'warning', hint: 'Top pair score' },
          { label: 'Average', value: sum?.average_score ?? '—', decimals: 1, unit: sum?.average_score !== null && sum?.average_score !== undefined ? '%' : undefined, icon: Gauge, tone: 'info', hint: 'Mean of highest matches' },
          {
            label: 'Pending review',
            value: sum?.matches?.pending ?? 0,
            icon: ScanSearch,
            tone: 'action',
            hint: `${sum?.matches?.confirmed ?? 0} confirmed · ${sum?.matches?.dismissed ?? 0} dismissed`,
            onClick: () => t.setFilter('review_status', 'pending'),
            selected: t.filters.review_status?.[0] === 'pending',
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader title="Distribution" description="Each submission's highest match, in 10-point bands" />
          <CardBody>
            {loading ? <Skeleton className="h-[200px] w-full" /> : <DistributionChart label="Similarity distribution" xLabel="Highest similarity (%)" data={similarityBuckets(meta?.distribution, threshold)} unit={{ one: 'submission', many: 'submissions' }} yLabel="Submissions" />}
          </CardBody>
          <div className="border-t border-line px-5 py-3">
            <BandLegend threshold={threshold} />
          </div>
        </Card>
        <Card className="flex flex-col">
          <CardHeader title="How to read this" icon={SlidersHorizontal} />
          <CardBody className="flex-1 space-y-3 text-sm text-ink-muted">
            <p>
              A pair is <span className="font-medium text-danger">flagged at {threshold}%</span> or more. A score is a flag, not a verdict: open the pair, read the highlighted passages, then dismiss or confirm it with a note.
            </p>
            <p>
              {meta?.assignment?.has_starter_text ? 'Starter text is excluded, so the question itself never counts as copying.' : 'No starter text is set. If students paste the question, add it as starter text so it is excluded.'}
            </p>
            {canManage ? (
              <Button asChild variant="ghost" size="sm" className="-ml-3 text-action">
                <Link to={`/assignments/${a.id}/edit#integrity`}>Change threshold or starter text</Link>
              </Button>
            ) : null}
          </CardBody>
          {canManage ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
              <p className="text-13 text-ink-subtle">After changing settings, compare everything again.</p>
              <Button size="sm" variant="secondary" icon={RefreshCw} loading={recheck.isPending} disabled={!enabled} onClick={doRecheck}>
                Re-check all
              </Button>
            </div>
          ) : null}
        </Card>
      </div>

      <DataTable
        label="Matched pairs"
        title="Matched pairs"
        description="Highest score first. Open a pair to compare the passages side by side."
        total={meta?.total}
        columns={columns}
        data={q.data?.data}
        loading={q.isFetching}
        error={q.error ? errorMessage(q.error) : null}
        onRetry={q.refetch}
        onRefresh={q.refetch}
        refreshing={q.isFetching}
        search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search a student' }}
        filters={[
          { id: 'review_status', label: 'Review', options: REVIEW_OPTIONS, value: t.filters.review_status?.[0] ?? '', onChange: (v) => t.setFilter('review_status', v) },
          { id: 'min_score', label: 'Score', options: minOptions, value: t.filters.min_score?.[0] ?? '', onChange: (v) => t.setFilter('min_score', v) },
        ]}
        onClearFilters={t.reset}
        sorting={t.sorting}
        onSortingChange={t.setSorting}
        manualSorting
        exportable={`similarity-${a.id}`}
        storageKey="assignment-pairs"
        pagination={{ page: t.page, pageSize: t.pageSize, total: meta?.total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
        onRowClick={(m) => navigate(`/similarity/${m.id}`)}
        getRowId={(m) => String(m.id)}
        mobileCard={(m) => (
          <div className="min-w-0 space-y-2">
            <PairCell match={m} />
            <div className="flex flex-wrap items-center gap-2">
              <ScoreBadge score={m.score} threshold={threshold} showBand />
              <StatusPill status={m.review_status} size="sm" />
            </div>
          </div>
        )}
        empty={{
          icon: CheckCircle2,
          title: enabled ? 'No matching pairs' : 'Nothing compared',
          description: enabled ? 'No two submissions share enough text to be listed. New matches appear as students submit.' : 'Turn similarity checks on to compare submissions.',
        }}
      />
    </div>
  )
}

