import { FileText, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { dueLabel, formatShortDateTime } from '@/core/format'
import { errorMessage } from '@/core/query'
import { useCourseAssignments } from '@/features/assignments/hooks/useAssignments'
import { Button, DataTable, ProgressBar, StatusPill, useTableState } from '@/shared/ui'
import { assignmentStatusKey } from '@/features/assignments/assignmentStatus'

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'closed', label: 'Closed' },
]

const Num = ({ value, tone }) => (value ? <span className={`tabular-nums font-medium ${tone ?? 'text-ink'}`}>{value}</span> : <span className="tabular-nums text-ink-subtle">0</span>)

/** Staff course tab: every assignment with submission progress. Row → assignment page. */
export function StaffAssignmentsTab({ courseId, canManage }) {
  const navigate = useNavigate()
  const t = useTableState({ prefix: 'a_', filters: ['status'], defaultSort: { id: 'due_at', desc: false } })
  const params = useMemo(() => ({ ...t.params, status: t.filters.status?.[0] }), [t.params, t.filters])
  const q = useCourseAssignments(courseId, params)
  const rows = q.data?.data

  const columns = useMemo(
    () => [
      {
        accessorKey: 'title',
        header: 'Assignment',
        cell: ({ row }) => (
          <span className="block min-w-0">
            <span className="block max-w-[28rem] truncate font-medium text-ink" title={row.original.title}>{row.original.title}</span>
            <span className="block truncate text-xs text-ink-subtle md:hidden">Due {formatShortDateTime(row.original.due_at)}</span>
          </span>
        ),
      },
      { id: 'status', header: 'Status', enableSorting: false, cell: ({ row }) => <StatusPill status={assignmentStatusKey(row.original)} size="sm" /> },
      {
        accessorKey: 'due_at',
        header: 'Due',
        meta: { hideBelow: 'md', exportValue: (r) => r.due_at },
        cell: ({ row }) => {
          const a = row.original
          const d = dueLabel(a.due_at)
          return (
            <span className="block whitespace-nowrap">
              <span className="block text-ink">{formatShortDateTime(a.due_at)}</span>
              {a.status === 'published' && !a.is_scheduled ? <span className={`block text-xs ${d.tone === 'danger' ? 'text-ink-subtle' : d.tone === 'warning' ? 'text-warning' : 'text-ink-subtle'}`}>{d.tone === 'danger' ? (a.is_open ? 'Late window open' : 'Past due') : d.text}</span> : null}
            </span>
          )
        },
      },
      {
        id: 'submitted',
        header: 'Submitted',
        enableSorting: false,
        meta: { exportValue: (r) => `${r.counts?.submitted ?? 0}/${r.counts?.enrolled ?? 0}` },
        cell: ({ row }) => {
          const c = row.original.counts ?? {}
          return (
            <span className="flex min-w-[96px] max-w-[160px] flex-col gap-1">
              <span className="text-13 tabular-nums text-ink">
                {c.submitted ?? 0}
                <span className="text-ink-subtle"> / {c.enrolled ?? 0}</span>
              </span>
              <ProgressBar value={c.submitted ?? 0} max={Math.max(c.enrolled ?? 0, 1)} size="sm" tone="info" />
            </span>
          )
        },
      },
      { id: 'graded', header: 'Graded', enableSorting: false, meta: { align: 'end', hideBelow: 'lg' }, cell: ({ row }) => <Num value={row.original.counts?.graded} /> },
      { id: 'flagged', header: 'Flagged', enableSorting: false, meta: { align: 'end' }, cell: ({ row }) => <Num value={row.original.counts?.flagged} tone="text-danger" /> },
      { id: 'late', header: 'Late', enableSorting: false, meta: { align: 'end', hideBelow: 'lg' }, cell: ({ row }) => <Num value={row.original.counts?.late} tone="text-warning" /> },
    ],
    [],
  )

  const newButton = canManage ? (
    <Button asChild size="sm" icon={Plus}>
      <Link to={`/assignments/new?course=${courseId}`}>New assignment</Link>
    </Button>
  ) : null

  return (
    <DataTable
      label="Assignments"
      title="Assignments"
      total={q.data?.meta?.total}
      columns={columns}
      data={rows}
      loading={q.isFetching}
      error={q.error ? errorMessage(q.error) : undefined}
      onRetry={q.refetch}
      search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search assignments' }}
      filters={[{ id: 'status', label: 'Status', options: STATUS_OPTIONS, value: t.filters.status?.[0] ?? '', onChange: (v) => t.setFilter('status', v) }]}
      onClearFilters={t.reset}
      sorting={t.sorting}
      onSortingChange={t.setSorting}
      manualSorting
      storageKey="course-assignments"
      actions={newButton}
      empty={{
        icon: FileText,
        title: 'No assignments yet',
        description: canManage ? 'Create one with a rubric and allowed file types, then publish it.' : 'The teacher has not created any assignments.',
        action: newButton,
      }}
      onRowClick={(r) => navigate(`/assignments/${r.id}`)}
      pagination={{ page: t.page, pageSize: t.pageSize, total: q.data?.meta?.total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
      getRowId={(r) => String(r.id)}
    />
  )
}
