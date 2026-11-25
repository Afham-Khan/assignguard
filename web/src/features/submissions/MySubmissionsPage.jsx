import { BookOpen, CheckCircle2, Clock, FileCheck2, GraduationCap, ReceiptText } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { formatScore, formatSmartDate } from '@/core/format'
import { errorMessage } from '@/core/query'
import { studentStatus } from '@/features/assignments/assignmentStatus'
import { useStudentAssignments } from '@/features/assignments/hooks/useAssignments'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Badge, Button, DataTable, FigureStrip, PageHeader, StatusPill } from '@/shared/ui'
import { ReceiptSheet } from './components/ReceiptSheet'

const STATUS_OPTIONS = [
  { value: 'graded', label: 'Graded' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'late', label: 'Submitted late' },
  { value: 'not_submitted', label: 'Not submitted' },
  { value: 'missing', label: 'Missing' },
]

/** Every assignment across the student's courses with where their submission stands (client mode). */
export default function MySubmissionsPage() {
  const navigate = useNavigate()
  const { assignments, courses, isPending, error, refetch, isFetching } = useStudentAssignments()
  const [status, setStatus] = useState([])
  const [course, setCourse] = useState('')
  const [receiptFor, setReceiptFor] = useState(null)

  const rows = useMemo(
    () =>
      assignments
        .map((a) => ({ ...a, _status: studentStatus(a), _sub: a.my_submission?.attempts ? a.my_submission : null }))
        .sort((x, y) => (y._sub?.last_submitted_at ?? '').localeCompare(x._sub?.last_submitted_at ?? '') || (x.due_at ?? '').localeCompare(y.due_at ?? '')),
    [assignments],
  )
  const shown = useMemo(() => rows.filter((r) => (!status.length || status.includes(r._status.key)) && (!course || String(r.course_id) === course)), [rows, status, course])

  const submittedCount = rows.filter((r) => r._sub).length
  const lateCount = rows.filter((r) => r._sub?.is_late).length
  const gradedCount = rows.filter((r) => r._status.key === 'graded').length
  const todo = rows.filter((r) => r._status.key === 'not_submitted').length

  const columns = useMemo(
    () => [
      {
        accessorKey: 'title',
        header: 'Assignment',
        cell: ({ row }) => (
          <span className="block min-w-0">
            <span className="block truncate font-medium text-ink">{row.original.title}</span>
            <span className="block truncate text-xs text-ink-subtle md:hidden">{row.original.course?.code}</span>
          </span>
        ),
      },
      {
        id: 'course',
        header: 'Course',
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
        accessorFn: (r) => r._status.label,
        cell: ({ row }) => (
          <StatusPill tone={row.original._status.tone} size="sm">
            {row.original._status.key === 'graded' ? 'Graded' : row.original._status.label}
          </StatusPill>
        ),
      },
      { id: 'versions', header: 'Versions', accessorFn: (r) => r._sub?.attempts ?? 0, meta: { align: 'end', hideBelow: 'lg' }, cell: ({ getValue }) => <span className="tabular-nums text-ink-muted">{getValue() || '—'}</span> },
      {
        id: 'last',
        header: 'Last submitted',
        accessorFn: (r) => r._sub?.last_submitted_at ?? '',
        meta: { hideBelow: 'md' },
        cell: ({ row }) => <span className="whitespace-nowrap text-ink-muted">{row.original._sub ? formatSmartDate(row.original._sub.last_submitted_at) : '—'}</span>,
      },
      {
        id: 'late',
        header: 'Late',
        accessorFn: (r) => (r._sub?.is_late ? 1 : 0),
        meta: { hideBelow: 'lg' },
        cell: ({ row }) =>
          row.original._sub?.is_late ? (
            <StatusPill tone="warning" size="sm">
              {row.original._sub.late_days} {row.original._sub.late_days === 1 ? 'day' : 'days'}
            </StatusPill>
          ) : (
            <span className="text-ink-subtle">—</span>
          ),
      },
      {
        id: 'score',
        header: 'Score',
        accessorFn: (r) => r._status.score ?? -1,
        meta: { align: 'end' },
        cell: ({ row }) =>
          row.original._status.key === 'graded' ? (
            <span className="whitespace-nowrap font-medium tabular-nums text-ink">{formatScore(row.original._status.score, row.original.max_points)}</span>
          ) : (
            <span className="text-ink-subtle">—</span>
          ),
      },
      {
        id: 'receipt',
        header: 'Receipt',
        enableSorting: false,
        cell: ({ row }) =>
          row.original._sub ? (
            <Button variant="ghost" size="sm" icon={ReceiptText} onClick={() => setReceiptFor(row.original.id)} className="-ml-2">
              View
            </Button>
          ) : (
            <span className="text-ink-subtle">—</span>
          ),
      },
    ],
    [],
  )

  return (
    <PageContainer>
      <PageHeader title="My submissions" subtitle="Everything you have handed in, with receipts, late days and released grades." />
      <FigureStrip
        className="mb-6"
        loading={isPending}
        items={[
          { label: 'Submitted', value: submittedCount, icon: FileCheck2, hint: `${rows.length} assignments in total` },
          { label: 'Still to submit', value: todo, icon: Clock, tone: 'warning', emphasis: todo > 0, hint: 'open and not handed in' },
          { label: 'Graded', value: gradedCount, icon: GraduationCap, tone: 'success', to: '/grades', hint: 'grades released to you' },
          { label: 'Submitted late', value: lateCount, icon: CheckCircle2, tone: lateCount ? 'warning' : 'success', hint: lateCount ? 'penalties may apply' : 'all on time' },
        ]}
      />
      <DataTable
        label="My submissions"
        title="Assignments"
        total={shown.length}
        columns={columns}
        data={isPending ? undefined : shown}
        loading={isPending}
        error={error && !assignments.length ? errorMessage(error) : undefined}
        onRetry={refetch}
        onRefresh={refetch}
        refreshing={isFetching && !isPending}
        search
        searchPlaceholder="Search assignments"
        filters={[
          { id: 'status', label: 'Status', options: STATUS_OPTIONS.map((o) => ({ ...o, count: rows.filter((r) => r._status.key === o.value).length })), value: status, onChange: setStatus, multiple: true },
          { id: 'course', label: 'Course', icon: BookOpen, options: courses.map((c) => ({ value: String(c.id), label: c.code })), value: course, onChange: setCourse },
        ]}
        onClearFilters={() => {
          setStatus([])
          setCourse('')
        }}
        storageKey="my-submissions"
        pagination="client"
        defaultPageSize={25}
        empty={{
          icon: FileCheck2,
          title: courses.length ? 'No assignments yet' : 'Join a course first',
          description: courses.length ? 'When your teachers publish assignments they show up here.' : 'Your submissions appear here once you are enrolled and hand something in.',
          action: (
            <Button asChild variant="secondary" size="sm">
              <Link to="/courses">Go to courses</Link>
            </Button>
          ),
        }}
        onRowClick={(r) => navigate(`/assignments/${r.id}`)}
        getRowId={(r) => String(r.id)}
      />
      <ReceiptSheet open={receiptFor !== null} onOpenChange={(o) => !o && setReceiptFor(null)} assignmentId={receiptFor} />
    </PageContainer>
  )
}
