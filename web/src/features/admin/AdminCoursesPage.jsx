import { Archive, CalendarRange, Library } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { formatCount } from '@/core/format'
import { errorMessage } from '@/core/query'
import { useTermOptions } from '@/features/courses/hooks/useCourses'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Avatar, DataTable, PageHeader, StatusPill, useTableState } from '@/shared/ui'
import { useAdminCourses } from './hooks/useAdmin'

const STATUS_OPTIONS = [
  { value: 'false', label: 'Active' },
  { value: 'true', label: 'Archived' },
]

const columns = [
  {
    accessorKey: 'code',
    header: 'Course',
    cell: ({ row }) => (
      <span className="block min-w-0">
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-xs font-semibold text-ink-muted">{row.original.code}</span>
          {row.original.section ? <span className="shrink-0 text-xs text-ink-subtle">§{row.original.section}</span> : null}
        </span>
        <span className="block max-w-[28rem] truncate font-medium text-ink" title={row.original.title}>{row.original.title}</span>
      </span>
    ),
    meta: { exportValue: (r) => r.code },
  },
  { accessorKey: 'title', header: 'Title', meta: { defaultHidden: true, hideInCard: true } },
  {
    id: 'teacher',
    accessorFn: (r) => r.teacher?.name ?? '',
    header: 'Teacher',
    enableSorting: false,
    cell: ({ row }) =>
      row.original.teacher ? (
        <span className="flex min-w-0 items-center gap-2">
          <Avatar name={row.original.teacher.name} size="xs" />
          <span className="truncate text-ink-muted">{row.original.teacher.name}</span>
        </span>
      ) : (
        <span className="text-ink-subtle">—</span>
      ),
  },
  { accessorKey: 'term', header: 'Term', meta: { hideBelow: 'md' }, cell: ({ getValue }) => <span className="whitespace-nowrap text-ink-muted">{getValue()}</span> },
  { accessorKey: 'students_count', header: 'Students', enableSorting: false, meta: { align: 'end' }, cell: ({ getValue }) => formatCount(getValue() ?? 0) },
  { accessorKey: 'assignments_count', header: 'Assignments', enableSorting: false, meta: { align: 'end', hideBelow: 'lg' }, cell: ({ getValue }) => formatCount(getValue() ?? 0) },
  {
    accessorKey: 'is_archived',
    header: 'Status',
    enableSorting: false,
    meta: { exportValue: (r) => (r.is_archived ? 'Archived' : 'Active') },
    cell: ({ getValue }) => <StatusPill status={getValue() ? 'archived' : 'active'} size="sm" />,
  },
]

/** Every course on the platform (read-only for admins; rows open the course page). */
export default function AdminCoursesPage() {
  const navigate = useNavigate()
  const t = useTableState({ filters: ['term', 'archived'], defaultSort: { id: 'code', desc: false } })
  const terms = useTermOptions()
  // Without a status chip the admin sees everything, archived included.
  const params = useMemo(() => ({ ...t.params, term: t.filters.term[0], archived: t.filters.archived[0] ?? 'all' }), [t.params, t.filters])
  const q = useAdminCourses(params)

  return (
    <PageContainer>
      <PageHeader title="Courses" subtitle="Every course on the platform, with its teacher and size. Open one to see it as its teacher does, read-only." />
      <DataTable
        label="Courses"
        title="All courses"
        total={q.data?.meta?.total}
        columns={columns}
        data={q.data?.data}
        loading={q.isFetching}
        error={q.error ? errorMessage(q.error) : undefined}
        onRetry={q.refetch}
        onRefresh={q.refetch}
        refreshing={q.isFetching}
        search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search code or title' }}
        filters={[
          { id: 'term', label: 'Term', icon: CalendarRange, options: terms, value: t.filters.term[0] ?? '', onChange: (v) => t.setFilter('term', v) },
          { id: 'archived', label: 'Status', icon: Archive, options: STATUS_OPTIONS, value: t.filters.archived[0] ?? '', onChange: (v) => t.setFilter('archived', v) },
        ]}
        onClearFilters={t.reset}
        sorting={t.sorting}
        onSortingChange={t.setSorting}
        manualSorting
        storageKey="admin-courses"
        exportable="courses"
        onRowClick={(r) => navigate(`/courses/${r.id}`)}
        empty={{ icon: Library, title: 'No courses yet', description: 'Teachers create courses from their Courses page. They will all appear here.' }}
        pagination={{ page: t.page, pageSize: t.pageSize, total: q.data?.meta?.total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
        getRowId={(r) => String(r.id)}
      />
    </PageContainer>
  )
}
