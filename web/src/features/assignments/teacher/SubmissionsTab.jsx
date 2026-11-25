import { useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Clock, Download, Flag, Inbox, PenLine, Receipt, ScanSearch } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { formatRelative, formatScore, formatSmartDate } from '@/core/format'
import { errorMessage } from '@/core/query'
import { similarityApi, similarityKeys } from '@/features/similarity/hooks/useSimilarity'
import { ReceiptSheet } from '@/features/submissions/components/ReceiptSheet'
import { downloadVersion } from '@/features/submissions/hooks/useSubmissions'
import { Avatar, Badge, DataTable, ScoreBadge, Spinner, StatusPill, Tooltip, useTableState } from '@/shared/ui'
import { useRoster } from '../hooks/useTeacherAssignment'

const STATUS_OPTIONS = [
  { value: 'submitted', label: 'Submitted', hint: 'Waiting for a grade' },
  { value: 'graded', label: 'Graded', hint: 'Not released yet' },
  { value: 'returned', label: 'Released', hint: 'Students can see the grade' },
  { value: 'missing', label: 'Missing', hint: 'No submission' },
]

export const ROSTER_STATUS = {
  submitted: { label: 'Submitted', tone: 'info' },
  graded: { label: 'Graded', tone: 'action' },
  returned: { label: 'Released', tone: 'success' },
  missing: { label: 'Missing', tone: 'danger' },
}

export function RosterStatus({ status, size = 'sm' }) {
  const s = ROSTER_STATUS[status] ?? ROSTER_STATUS.submitted
  return (
    <StatusPill tone={s.tone} size={size}>
      {s.label}
    </StatusPill>
  )
}

/** Similarity cell: checking spinner, failed/skipped labels, or the score in its band. */
export function SimilarityCell({ similarity, threshold }) {
  if (!similarity) return <span className="text-ink-subtle">—</span>
  if (similarity.status === 'pending' || similarity.status === 'processing')
    return (
      <span className="inline-flex items-center gap-1.5 text-13 text-ink-muted">
        <Spinner size="sm" label={false} /> Checking
      </span>
    )
  if (similarity.status === 'failed') return <StatusPill status="failed" size="sm" dot={false} />
  if (similarity.status === 'skipped')
    return (
      <Tooltip content="Too short, or no text could be extracted">
        <span className="text-13 text-ink-subtle">Skipped</span>
      </Tooltip>
    )
  return (
    <span className="inline-flex items-center gap-1.5">
      <ScoreBadge score={similarity.score} threshold={threshold} />
      {similarity.flagged ? <Flag className="size-3.5 text-danger" aria-label="Flagged" /> : null}
    </span>
  )
}

const lateText = (s) => `Late · ${s.late_days} ${s.late_days === 1 ? 'day' : 'days'}`

function ScoreCell({ submission, max }) {
  const g = submission?.grade
  if (!g || g.final_score === null || g.final_score === undefined) return <span className="text-ink-subtle">—</span>
  return (
    <span className="inline-flex flex-col items-end">
      <span className="font-medium text-ink">{formatScore(g.final_score, max)}</span>
      {g.penalty ? <span className="text-xs text-warning">−{formatScore(g.penalty)} late</span> : null}
    </span>
  )
}

/** Teacher: the whole roster for one assignment (missing students included), server paged, state in the URL. */
export function SubmissionsTab({ assignment: a }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [receipt, setReceipt] = useState(null)
  const t = useTableState({ filters: ['status', 'flagged', 'late'], defaultSort: { id: 'name', desc: false } })
  // The roster endpoint takes one status and boolean flags (not arrays).
  const params = useMemo(
    () => ({
      page: t.params.page,
      per_page: t.params.per_page,
      search: t.params.search,
      sort: t.params.sort,
      direction: t.params.direction,
      status: t.filters.status?.[0],
      flagged: t.filters.flagged?.[0] === '1' ? 1 : undefined,
      late: t.filters.late?.[0] === '1' ? 1 : undefined,
    }),
    [t.params, t.filters],
  )
  const q = useRoster(a.id, params)
  const threshold = a.similarity_threshold ?? 40
  const max = a.max_points

  const openCompare = async (row) => {
    const sid = row.student.student_no || row.student.name
    const params2 = { search: sid, per_page: 10 }
    try {
      const res = await qc.fetchQuery({ queryKey: similarityKeys.pairs(a.id, params2), queryFn: ({ signal }) => similarityApi.pairs(a.id, params2, signal) })
      const top = (res.data ?? []).find((m) => m.submission_a?.id === row.submission.id || m.submission_b?.id === row.submission.id)
      if (top) navigate(`/similarity/${top.id}`)
      else toast('No matched pair found for this student.')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const columns = useMemo(
    () => [
      {
        id: 'name',
        accessorFn: (r) => r.student.name,
        header: 'Student',
        meta: { exportValue: (r) => r.student.name },
        cell: ({ row }) => {
          const r = row.original
          return (
            <span className="flex min-w-0 items-center gap-2.5">
              <Avatar name={r.student.name} size="sm" />
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate font-medium text-ink">{r.student.name}</span>
                  {!r.enrolled ? (
                    <Badge size="sm" tone="outline">
                      Unenrolled
                    </Badge>
                  ) : null}
                </span>
                <span className="block truncate font-mono text-xs text-ink-subtle">{r.student.student_no ?? r.student.email}</span>
              </span>
            </span>
          )
        },
      },
      { id: 'status', header: 'Status', enableSorting: false, meta: { exportValue: (r) => ROSTER_STATUS[r.status]?.label }, cell: ({ row }) => <RosterStatus status={row.original.status} /> },
      {
        id: 'submitted_at',
        accessorFn: (r) => r.submission?.last_submitted_at ?? '',
        header: 'Submitted',
        meta: { exportValue: (r) => r.submission?.last_submitted_at ?? '' },
        cell: ({ row }) => {
          const s = row.original.submission
          if (!s) return <span className="text-ink-subtle">—</span>
          return (
            <span className="flex flex-col items-start gap-0.5 whitespace-nowrap">
              <Tooltip content={formatSmartDate(s.last_submitted_at)}>
                <span className="text-ink-muted">{formatRelative(s.last_submitted_at)}</span>
              </Tooltip>
              {s.is_late ? (
                <StatusPill tone="warning" size="sm" dot={false}>
                  {lateText(s)}
                </StatusPill>
              ) : null}
            </span>
          )
        },
      },
      {
        id: 'version',
        header: 'Version',
        enableSorting: false,
        meta: { align: 'end', hideBelow: 'xl', exportValue: (r) => r.submission?.current_version?.version_no ?? '' },
        cell: ({ row }) => {
          const s = row.original.submission
          if (!s) return <span className="text-ink-subtle">—</span>
          return (
            <span className="text-ink-muted">
              v{s.current_version?.version_no ?? s.attempts}
              <span className="text-ink-subtle"> · {s.attempts}/{a.max_attempts}</span>
            </span>
          )
        },
      },
      {
        id: 'similarity',
        accessorFn: (r) => r.submission?.similarity?.score ?? -1,
        header: 'Similarity',
        meta: { align: 'end', exportValue: (r) => r.submission?.similarity?.score ?? '' },
        cell: ({ row }) => <SimilarityCell similarity={row.original.submission?.similarity} threshold={threshold} />,
      },
      {
        id: 'score',
        accessorFn: (r) => r.submission?.grade?.final_score ?? -1,
        header: 'Score',
        meta: { align: 'end', exportValue: (r) => r.submission?.grade?.final_score ?? '' },
        cell: ({ row }) => <ScoreCell submission={row.original.submission} max={max} />,
      },
      {
        id: 'released',
        header: 'Released',
        enableSorting: false,
        meta: { hideBelow: 'lg', exportValue: (r) => (r.submission?.is_released ? 'yes' : 'no') },
        cell: ({ row }) =>
          row.original.submission?.is_released ? (
            <Tooltip content={formatSmartDate(row.original.submission.grade?.released_at)}>
              <span className="inline-flex items-center gap-1 text-13 text-success">
                <CheckCircle2 className="size-4" aria-hidden="true" /> Yes
              </span>
            </Tooltip>
          ) : (
            <span className="text-13 text-ink-subtle">No</span>
          ),
      },
    ],
    [a.max_attempts, threshold, max],
  )

  const rowActions = (r) => {
    if (!r.submission) return []
    const s = r.submission
    return [
      { label: s.grade?.final_score !== null && s.grade?.final_score !== undefined ? 'Open grade' : 'Grade', icon: PenLine, onSelect: () => navigate(`/submissions/${s.id}/grade`) },
      {
        label: 'Download latest',
        icon: Download,
        disabled: !s.current_version,
        onSelect: async () => {
          const res = await downloadVersion(s.current_version)
          if (!res.ok) toast.error(res.message)
        },
      },
      { label: 'View receipt', icon: Receipt, disabled: !s.current_version, onSelect: () => setReceipt(s.current_version?.id) },
      { label: 'Compare top match', icon: ScanSearch, disabled: !s.similarity?.flagged, separated: true, onSelect: () => openCompare(r) },
    ]
  }

  const mobileCard = (r) => {
    const s = r.submission
    return (
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar name={r.student.name} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-ink">{r.student.name}</span>
            <span className="block truncate font-mono text-xs text-ink-subtle">{r.student.student_no}</span>
          </span>
          <RosterStatus status={r.status} />
        </div>
        {s ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-[42px] text-13">
            <span className="inline-flex items-center gap-1 text-ink-muted">
              <Clock className="size-3.5" aria-hidden="true" />
              {formatRelative(s.last_submitted_at)}
            </span>
            {s.is_late ? (
              <StatusPill tone="warning" size="sm" dot={false}>
                {lateText(s)}
              </StatusPill>
            ) : null}
            <SimilarityCell similarity={s.similarity} threshold={threshold} />
            {s.grade?.final_score !== null && s.grade?.final_score !== undefined ? <ScoreCell submission={s} max={max} /> : null}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <>
      <DataTable
        label="Submissions"
        title="Submissions"
        description="Every enrolled student, including those who have not submitted"
        total={q.data?.meta?.total}
        columns={columns}
        data={q.data?.data}
        loading={q.isFetching}
        error={q.error ? errorMessage(q.error) : null}
        onRetry={q.refetch}
        onRefresh={q.refetch}
        refreshing={q.isFetching}
        search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search name or student no.' }}
        filters={[
          { id: 'status', label: 'Status', options: STATUS_OPTIONS, value: t.filters.status?.[0] ?? '', onChange: (v) => t.setFilter('status', v) },
          { id: 'flagged', label: 'Flagged', icon: Flag, options: [{ value: '1', label: 'Flagged only' }], value: t.filters.flagged?.[0] ?? '', onChange: (v) => t.setFilter('flagged', v) },
          { id: 'late', label: 'Late', icon: Clock, options: [{ value: '1', label: 'Late only' }], value: t.filters.late?.[0] ?? '', onChange: (v) => t.setFilter('late', v) },
        ]}
        onClearFilters={t.reset}
        sorting={t.sorting}
        onSortingChange={t.setSorting}
        manualSorting
        exportable={`submissions-${a.id}`}
        storageKey="assignment-roster"
        rowActions={rowActions}
        mobileCard={mobileCard}
        pagination={{ page: t.page, pageSize: t.pageSize, total: q.data?.meta?.total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
        onRowClick={(r) => navigate(`/submissions/${r.submission.id}/grade`)}
        canClickRow={(r) => Boolean(r.submission)}
        getRowId={(r) => String(r.student.id)}
        empty={{ icon: Inbox, title: 'No students yet', description: 'Students appear here once they join the course.' }}
      />
      <ReceiptSheet open={Boolean(receipt)} onOpenChange={(o) => !o && setReceipt(null)} versionId={receipt} />
    </>
  )
}
