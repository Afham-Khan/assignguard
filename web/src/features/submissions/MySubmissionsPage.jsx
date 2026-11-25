import { AlertTriangle, BookOpen, Clock, FileCheck2, Percent, ReceiptText } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { formatDate, formatScore, formatSmartDate } from '@/core/format'
import { errorMessage } from '@/core/query'
import { useCourses } from '@/features/courses/hooks/useCourses'
import { useDashboard } from '@/features/dashboard/hooks/useDashboard'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Badge, Button, DataTable, FigureStrip, PageHeader, StatusPill, Tooltip, useTableState } from '@/shared/ui'
import { ReceiptSheet } from './components/ReceiptSheet'
import { useMySubmissions } from './hooks/useSubmissions'

/** Filter chips speak the student's words; "Awaiting grade" covers graded-but-not-released (status graded). */
const STATUS_OPTIONS = [
  { value: 'returned', label: 'Graded' },
  { value: 'submitted', label: 'Awaiting grade' },
  { value: 'missing', label: 'Missing' },
  { value: 'not_required', label: 'Not required' },
]
const toApiStatus = (values) => values.flatMap((v) => (v === 'submitted' ? ['submitted', 'graded'] : [v]))

const ALL_MY_COURSES = { per_page: 100, archived: 'all' }

/** What the student reads for one row of GET /me/submissions. */
function RowStatus({ row }) {
  if (row.status === 'not_required')
    return (
      <Tooltip content="You joined after this closed">
        <span className="inline-flex" tabIndex={0}>
          <StatusPill tone="neutral" size="sm">
            Not required
          </StatusPill>
        </span>
      </Tooltip>
    )
  if (row.status === 'missing')
    return (
      <StatusPill tone="danger" size="sm">
        Missing
      </StatusPill>
    )
  if (row.released)
    return (
      <StatusPill tone="success" size="sm">
        Graded
      </StatusPill>
    )
  return (
    <StatusPill tone={row.is_late ? 'warning' : 'info'} size="sm">
      {row.is_late ? 'Submitted late' : 'Submitted'}
    </StatusPill>
  )
}

/** Every assignment the student handed in or that is over, across all enrolled courses (server mode). */
export default function MySubmissionsPage() {
  const navigate = useNavigate()
  const [receiptFor, setReceiptFor] = useState(null)
  const t = useTableState({ filters: ['status', 'course_id'], defaultSort: { id: 'due_at', desc: true } })
  const params = useMemo(() => {
    const p = { ...t.params, course_id: t.filters.course_id?.[0] }
    if (t.filters.status?.length) p.status = toApiStatus(t.filters.status)
    return p
  }, [t.params, t.filters])
  const q = useMySubmissions(params)
  const courses = useCourses(ALL_MY_COURSES)
  const dash = useDashboard()
  const stats = dash.data?.role === 'student' ? dash.data.stats : {}
  const courseList = courses.data?.data ?? []
  const total = q.data?.meta?.total

  const columns = useMemo(
    () => [
      {
        id: 'title',
        accessorFn: (r) => r.assignment.title,
        header: 'Assignment',
        cell: ({ row }) => (
          <span className="block min-w-0">
            <span className="block max-w-[28rem] truncate font-medium text-ink" title={row.original.assignment.title}>{row.original.assignment.title}</span>
            <span className="block truncate text-xs text-ink-subtle md:hidden">{row.original.course?.code}</span>
          </span>
        ),
      },
      {
        id: 'course',
        header: 'Course',
        enableSorting: false,
        accessorFn: (r) => r.course?.code,
        meta: { hideBelow: 'md', hideInCard: true },
        cell: ({ row }) => (
          <Badge mono size="sm">
            {row.original.course?.code}
          </Badge>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        accessorFn: (r) => r.status,
        cell: ({ row }) => <RowStatus row={row.original} />,
      },
      {
        id: 'due_at',
        header: 'Due',
        accessorFn: (r) => r.assignment.due_at ?? '',
        meta: { hideBelow: 'lg', hideInCard: true },
        cell: ({ row }) => <span className="whitespace-nowrap text-ink-muted">{row.original.assignment.due_at ? formatDate(row.original.assignment.due_at) : '—'}</span>,
      },
      { id: 'versions', header: 'Versions', enableSorting: false, accessorFn: (r) => r.versions_count, meta: { align: 'end', hideBelow: 'lg' }, cell: ({ getValue }) => <span className="tabular-nums text-ink-muted">{getValue() || '—'}</span> },
      {
        id: 'last_submitted_at',
        header: 'Last submitted',
        accessorFn: (r) => r.last_submitted_at ?? '',
        meta: { hideBelow: 'md' },
        cell: ({ row }) => <span className="whitespace-nowrap text-ink-muted">{row.original.last_submitted_at ? formatSmartDate(row.original.last_submitted_at) : '—'}</span>,
      },
      {
        id: 'late',
        header: 'Late',
        enableSorting: false,
        accessorFn: (r) => (r.is_late ? 1 : 0),
        meta: { hideBelow: 'lg' },
        cell: ({ row }) =>
          row.original.is_late ? (
            <StatusPill tone="warning" size="sm">
              {row.original.late_days} {row.original.late_days === 1 ? 'day' : 'days'}
            </StatusPill>
          ) : (
            <span className="text-ink-subtle">—</span>
          ),
      },
      {
        id: 'score',
        header: 'Score',
        enableSorting: false,
        accessorFn: (r) => r.final_score ?? -1,
        meta: { align: 'end' },
        cell: ({ row }) =>
          row.original.released && row.original.final_score !== null ? (
            <span className="whitespace-nowrap font-medium tabular-nums text-ink">{formatScore(row.original.final_score, row.original.assignment.max_points)}</span>
          ) : (
            <span className="text-ink-subtle">—</span>
          ),
      },
      {
        id: 'receipt',
        header: 'Receipt',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.current_version ? (
            <Button
              variant="ghost"
              size="sm"
              icon={ReceiptText}
              onClick={(e) => {
                e.stopPropagation()
                setReceiptFor(row.original.current_version.id)
              }}
              className="-ml-2"
            >
              View
            </Button>
          ) : (
            <span className="text-ink-subtle">—</span>
          ),
      },
    ],
    [],
  )

  const hasStats = dash.isSuccess && stats.submitted !== undefined
  const missing = stats.missing ?? 0
  const average = stats.average === null || stats.average === undefined ? null : Number(stats.average)
  const filtered = Boolean(t.search || t.filters.status?.length || t.filters.course_id?.length)

  return (
    <PageContainer>
      <PageHeader title="My submissions" subtitle="Everything you have handed in, with receipts, late days and released grades." />
      <FigureStrip
        className="mb-6"
        loading={dash.isPending}
        items={[
          { label: 'Submitted', value: hasStats ? stats.submitted : 0, icon: FileCheck2, hint: 'assignments handed in' },
          { label: 'Still to submit', value: hasStats ? stats.upcoming_count : 0, icon: Clock, tone: 'warning', emphasis: stats.upcoming_count > 0, hint: 'open and not handed in' },
          { label: 'Missing', value: missing, icon: AlertTriangle, tone: missing ? 'danger' : 'success', emphasis: missing > 0, hint: missing ? 'closed without a submission' : 'nothing missed' },
          {
            label: 'Average grade',
            value: average === null ? '—' : average,
            decimals: 1,
            unit: average === null ? undefined : '%',
            icon: Percent,
            tone: 'success',
            to: '/grades',
            hint: average === null ? 'no grades released yet' : 'across released grades',
          },
        ]}
      />
      <DataTable
        label="My submissions"
        title="Assignments"
        total={total}
        columns={columns}
        data={q.data?.data}
        loading={q.isFetching}
        error={q.error ? errorMessage(q.error) : undefined}
        onRetry={q.refetch}
        onRefresh={q.refetch}
        refreshing={q.isRefetching}
        search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search assignments or courses' }}
        filters={[
          { id: 'status', label: 'Status', options: STATUS_OPTIONS, value: t.filters.status ?? [], onChange: (v) => t.setFilter('status', v), multiple: true },
          {
            id: 'course_id',
            label: 'Course',
            icon: BookOpen,
            options: courseList.map((c) => ({ value: String(c.id), label: c.code })),
            value: t.filters.course_id?.[0] ?? '',
            onChange: (v) => t.setFilter('course_id', v),
          },
        ]}
        onClearFilters={t.reset}
        sorting={t.sorting}
        onSortingChange={t.setSorting}
        manualSorting
        storageKey="my-submissions"
        pagination={{ page: t.page, pageSize: t.pageSize, total: total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
        empty={
          filtered
            ? undefined
            : {
                icon: FileCheck2,
                title: courseList.length ? 'Nothing handed in yet' : 'Join a course first',
                description: courseList.length ? 'Assignments show up here once you submit them or their deadline passes.' : 'Your submissions appear here once you are enrolled and hand something in.',
                action: (
                  <Button asChild variant="secondary" size="sm">
                    <Link to="/courses">Go to courses</Link>
                  </Button>
                ),
              }
        }
        onRowClick={(r) => navigate(`/assignments/${r.assignment.id}`)}
        getRowId={(r) => String(r.assignment.id)}
      />
      <ReceiptSheet open={receiptFor !== null} onOpenChange={(o) => !o && setReceiptFor(null)} versionId={receiptFor} />
    </PageContainer>
  )
}
