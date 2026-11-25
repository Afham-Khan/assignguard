import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download, Eye, Flag, MessageSquare, ScanSearch, ShieldAlert, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { formatFileSize, formatScore, formatSmartDate } from '@/core/format'
import { Avatar } from '@/shared/ui/Avatar'
import { Button } from '@/shared/ui/Button'
import { DataTable } from '@/shared/ui/DataTable'
import { ScoreBadge } from '@/shared/ui/ScoreBadge'
import { StatusPill } from '@/shared/ui/StatusPill'
import { useTableState } from '@/shared/ui/useTableState'
import { MOCK_SUBMISSIONS, fakeServerList } from './mockData'

const STATUS_OPTIONS = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'late', label: 'Late' },
  { value: 'graded', label: 'Graded' },
  { value: 'returned', label: 'Returned' },
]

const useColumns = () =>
  useMemo(
    () => [
      {
        accessorKey: 'student',
        header: 'Student',
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar name={row.original.student} size="sm" />
            <span className="min-w-0">
              <span className="block truncate font-medium text-ink">{row.original.student}</span>
              <span className="block truncate font-mono text-xs text-ink-subtle lg:hidden">{row.original.student_no}</span>
            </span>
          </span>
        ),
      },
      { accessorKey: 'student_no', header: 'Student no.', meta: { hideBelow: 'lg', hideInCard: true }, cell: ({ getValue }) => <span className="whitespace-nowrap font-mono text-13 text-ink-muted">{getValue()}</span> },
      { accessorKey: 'status', header: 'Status', cell: ({ getValue }) => <StatusPill status={getValue()} /> },
      { accessorKey: 'similarity_score', header: 'Similarity', meta: { align: 'end' }, cell: ({ getValue }) => <ScoreBadge score={getValue()} threshold={40} /> },
      { accessorKey: 'attempts', header: 'Attempts', meta: { align: 'end', hideBelow: 'xl' }, cell: ({ getValue }) => <span className="text-ink-muted">{getValue()}</span> },
      {
        accessorKey: 'last_submitted_at',
        header: 'Submitted',
        meta: { hideBelow: 'md', exportValue: (r) => r.last_submitted_at },
        cell: ({ getValue }) => <span className="whitespace-nowrap text-ink-muted">{formatSmartDate(getValue())}</span>,
      },
      { accessorKey: 'size', header: 'File', meta: { align: 'end', defaultHidden: true }, cell: ({ getValue }) => <span className="text-ink-muted">{formatFileSize(getValue())}</span> },
      {
        accessorKey: 'final_score',
        header: 'Grade',
        meta: { align: 'end' },
        sortingFn: 'basic',
        cell: ({ getValue }) => (getValue() === null ? <span className="text-ink-subtle">—</span> : <span className="font-medium">{formatScore(getValue(), 20)}</span>),
      },
    ],
    [],
  )

const rowActions = (row) => [
  { label: 'Open grading', icon: Eye, onSelect: () => toast(`Open ${row.student}`) },
  { label: 'Compare', icon: ScanSearch, onSelect: () => toast('Compare view'), disabled: !row.flagged },
  { label: 'Download file', icon: Download, onSelect: () => toast('Download started') },
  { label: 'Remove', icon: Trash2, danger: true, separated: true, onSelect: () => toast.error('Removed (demo)') },
]

/** Client mode: all 60 rows loaded; search, filters, sorting and paging happen in the browser. */
export function ClientTableDemo() {
  const columns = useColumns()
  const [status, setStatus] = useState([])
  const [flagged, setFlagged] = useState('')
  const rows = useMemo(
    () => MOCK_SUBMISSIONS.filter((r) => (!status.length || status.includes(r.status)) && (!flagged || (flagged === 'yes' ? r.flagged : !r.flagged))),
    [status, flagged],
  )
  return (
    <DataTable
      label="Submissions"
      title="Submissions"
      description="Client mode — 60 rows loaded once."
      total={rows.length}
      columns={columns}
      data={rows}
      search
      searchPlaceholder="Search students"
      filters={[
        { id: 'status', label: 'Status', options: STATUS_OPTIONS.map((o) => ({ ...o, count: MOCK_SUBMISSIONS.filter((r) => r.status === o.value).length })), value: status, onChange: setStatus, multiple: true },
        { id: 'flagged', label: 'Flagged', icon: Flag, options: [{ value: 'yes', label: 'Flagged only' }, { value: 'no', label: 'Not flagged' }], value: flagged, onChange: setFlagged },
      ]}
      onClearFilters={() => {
        setStatus([])
        setFlagged('')
      }}
      actions={
        <Button size="sm" icon={MessageSquare} variant="secondary">
          Release grades
        </Button>
      }
      exportable="submissions"
      storageKey="dev-submissions"
      selectable
      bulkActions={[
        { label: 'Release', icon: MessageSquare, onSelect: (sel, clear) => (toast.success(`Released ${sel.length} grades`), clear()) },
        { label: 'Flag', icon: ShieldAlert, onSelect: (sel) => toast(`Flagged ${sel.length}`) },
      ]}
      rowActions={rowActions}
      pagination="client"
      defaultPageSize={10}
      onRowClick={(r) => toast(`Row: ${r.student}`)}
      getRowId={(r) => String(r.id)}
    />
  )
}

/** Server mode: the pattern feature pages use — useTableState (URL) → query params → { data, meta }. */
export function ServerTableDemo() {
  const columns = useColumns()
  const t = useTableState({ prefix: 's_', filters: ['status', 'flagged'], defaultPageSize: 10 })
  const q = useQuery({
    queryKey: ['dev', 'submissions', t.params],
    queryFn: () => fakeServerList(t.params),
    placeholderData: keepPreviousData,
  })
  return (
    <DataTable
      label="Submissions (server)"
      title="Server mode"
      description="Paged, sorted and filtered by the (fake) API; state lives in the URL."
      total={q.data?.meta.total}
      columns={columns}
      data={q.data?.data}
      loading={q.isFetching}
      error={q.error?.message}
      onRetry={q.refetch}
      onRefresh={q.refetch}
      refreshing={q.isFetching}
      search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search name or student no.' }}
      filters={[
        { id: 'status', label: 'Status', options: STATUS_OPTIONS, value: t.filters.status, onChange: (v) => t.setFilter('status', v), multiple: true },
        { id: 'flagged', label: 'Flagged', icon: Flag, options: [{ value: 'yes', label: 'Flagged only' }, { value: 'no', label: 'Not flagged' }], value: t.filters.flagged[0] ?? '', onChange: (v) => t.setFilter('flagged', v) },
      ]}
      onClearFilters={t.reset}
      sorting={t.sorting}
      onSortingChange={t.setSorting}
      manualSorting
      storageKey="dev-submissions-server"
      rowActions={rowActions}
      pagination={{ page: t.page, pageSize: t.pageSize, total: q.data?.meta.total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
      getRowId={(r) => String(r.id)}
    />
  )
}
