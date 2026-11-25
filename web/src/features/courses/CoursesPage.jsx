import { Archive, BookOpen, ClipboardCheck, KeyRound, LayoutGrid, List, Plus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { isStudent, isTeacher, useMe } from '@/core/auth'
import { formatCount, formatDate } from '@/core/format'
import { errorMessage } from '@/core/query'
import { studentStatus } from '@/features/assignments/assignmentStatus'
import { useStudentAssignments } from '@/features/assignments/hooks/useAssignments'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, FigureStrip, PageHeader, SegmentedControl, StatusPill, Stagger, StaggerItem, useTableState } from '@/shared/ui'
import { CourseCardSkeleton, StudentCourseCard, TeacherCourseCard } from './components/CourseCards'
import { CourseFormSheet } from './components/CourseFormSheet'
import { termOptions } from './courseTerms'
import { JoinCourseDialog } from './components/JoinCourseDialog'
import { useCourses } from './hooks/useCourses'

export default function CoursesPage() {
  const { user } = useMe()
  return isStudent(user) ? <StudentCourses /> : <StaffCourses canCreate={isTeacher(user)} />
}

/* ─────────────────────────── Student ─────────────────────────── */

function StudentCourses() {
  const [joining, setJoining] = useState(false)
  const { courses, assignments, isPending, error, refetch, isFetching } = useStudentAssignments()

  const perCourse = useMemo(() => {
    const map = new Map()
    assignments.forEach((a) => {
      const entry = map.get(a.course_id) ?? { next: null, open: 0 }
      const todo = a.is_open && ['not_submitted'].includes(studentStatus(a).key)
      if (a.is_open) entry.open += 1
      if (todo && (!entry.next || (a.due_at ?? '') < (entry.next.due_at ?? ''))) entry.next = a
      map.set(a.course_id, entry)
    })
    return map
  }, [assignments])
  const listLoading = isPending && !courses.length

  return (
    <PageContainer>
      <PageHeader
        title="Courses"
        subtitle="The courses you are enrolled in this term."
        actions={
          <Button icon={KeyRound} onClick={() => setJoining(true)}>
            Join a course
          </Button>
        }
      />
      {error && !courses.length ? (
        <Card>
          <ErrorState description={errorMessage(error)} onRetry={refetch} retrying={isFetching} />
        </Card>
      ) : listLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <CourseCardSkeleton key={i} />
          ))}
        </div>
      ) : !courses.length ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="You're not in any course yet"
            description="Ask your teacher for the 8-character join code, then enter it here. Your assignments appear as soon as you join."
            action={
              <Button icon={KeyRound} onClick={() => setJoining(true)}>
                Join with a code
              </Button>
            }
          />
        </Card>
      ) : (
        <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((c) => {
            const info = perCourse.get(c.id)
            return (
              <StaggerItem key={c.id} className="min-w-0">
                <StudentCourseCard course={c} next={info?.next ?? null} openCount={info?.open ?? 0} nextLoading={!info && isPending} />
              </StaggerItem>
            )
          })}
        </Stagger>
      )}
      <JoinCourseDialog open={joining} onOpenChange={setJoining} />
    </PageContainer>
  )
}

/* ─────────────────────────── Teacher / admin ─────────────────────────── */

const VIEW_KEY = 'ag-courses-view'
const readView = () => {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'table'
  } catch {
    return 'table'
  }
}

const ARCHIVED_OPTIONS = [
  { value: 'false', label: 'Active' },
  { value: 'true', label: 'Archived' },
  { value: 'all', label: 'All courses' },
]

function StaffCourses({ canCreate }) {
  const navigate = useNavigate()
  const [view, setViewState] = useState(readView)
  const [creating, setCreating] = useState(false)
  const t = useTableState({ filters: ['term', 'archived'], defaultSort: { id: 'code', desc: false } })
  const params = useMemo(() => {
    const p = { ...t.params, term: t.filters.term?.[0], archived: t.filters.archived?.[0] }
    return p
  }, [t.params, t.filters])
  const q = useCourses(params)
  const rows = q.data?.data
  const total = q.data?.meta?.total

  const setView = (v) => {
    setViewState(v)
    try {
      window.localStorage.setItem(VIEW_KEY, v)
    } catch {
      /* private mode */
    }
  }

  const terms = useMemo(() => termOptions((rows ?? []).map((r) => r.term)), [rows])
  const figures = useMemo(() => {
    const list = rows ?? []
    return [
      { label: 'Courses', value: total ?? list.length, icon: BookOpen, hint: t.filters.archived?.[0] === 'true' ? 'archived' : 'in this view' },
      { label: 'Students', value: list.reduce((s, c) => s + (c.students_count ?? 0), 0), icon: Users, hint: 'enrolled across these courses' },
      {
        label: 'To grade',
        value: list.reduce((s, c) => s + (c.pending_grading_count ?? 0), 0),
        icon: ClipboardCheck,
        tone: 'warning',
        hint: 'submissions without a grade',
      },
    ]
  }, [rows, total, t.filters.archived])

  const columns = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: 'Course',
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-3">
            <Badge tone="action" mono className="max-sm:hidden">
              {row.original.code}
            </Badge>
            <span className="min-w-0">
              <span className="block truncate font-medium text-ink">{row.original.title}</span>
              <span className="block truncate text-xs text-ink-subtle">
                <span className="font-mono sm:hidden">{row.original.code} · </span>
                {row.original.teacher?.name}
              </span>
            </span>
          </span>
        ),
      },
      {
        accessorKey: 'term',
        header: 'Term',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-ink-muted">
            {row.original.term}
            {row.original.section ? ` · ${row.original.section}` : ''}
          </span>
        ),
      },
      { accessorKey: 'students_count', header: 'Students', enableSorting: false, meta: { align: 'end' }, cell: ({ getValue }) => <span className="tabular-nums">{formatCount(getValue() ?? 0)}</span> },
      { accessorKey: 'assignments_count', header: 'Assignments', enableSorting: false, meta: { align: 'end', hideBelow: 'md' }, cell: ({ getValue }) => <span className="tabular-nums">{formatCount(getValue() ?? 0)}</span> },
      {
        accessorKey: 'pending_grading_count',
        header: 'To grade',
        enableSorting: false,
        meta: { align: 'end' },
        cell: ({ getValue }) => (getValue() ? <StatusPill tone="warning" size="sm">{formatCount(getValue())}</StatusPill> : <span className="text-ink-subtle">0</span>),
      },
      {
        id: 'join',
        header: 'Joining',
        enableSorting: false,
        meta: { hideBelow: 'lg' },
        cell: ({ row }) =>
          row.original.is_archived ? (
            <StatusPill status="archived" size="sm" />
          ) : (
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              {row.original.join_code ? <span className="font-mono text-13 text-ink-muted">{row.original.join_code}</span> : null}
              <StatusPill tone={row.original.join_enabled ? 'success' : 'neutral'} size="sm">
                {row.original.join_enabled ? 'Open' : 'Off'}
              </StatusPill>
            </span>
          ),
      },
      { accessorKey: 'created_at', header: 'Created', meta: { hideBelow: 'xl', defaultHidden: true }, cell: ({ getValue }) => <span className="text-ink-muted">{formatDate(getValue())}</span> },
    ],
    [],
  )

  const filtered = Boolean(t.search || t.filters.term?.length || (t.filters.archived?.length && t.filters.archived[0] !== 'false'))

  return (
    <PageContainer>
      <PageHeader
        title="Courses"
        subtitle={canCreate ? 'Courses you teach. Open one to manage students, assignments and grades.' : 'Every course on AssignGuard (read-only).'}
        actions={
          canCreate ? (
            <Button icon={Plus} onClick={() => setCreating(true)}>
              New course
            </Button>
          ) : null
        }
      />
      <FigureStrip items={figures} loading={q.isPending} className="mb-6" />
      <DataTable
        label="Courses"
        title="All courses"
        total={total}
        columns={columns}
        data={rows}
        loading={q.isFetching}
        error={q.error ? errorMessage(q.error) : undefined}
        onRetry={q.refetch}
        onRefresh={q.refetch}
        refreshing={q.isRefetching}
        search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search code or title' }}
        filters={[
          { id: 'term', label: 'Term', options: terms, value: t.filters.term?.[0] ?? '', onChange: (v) => t.setFilter('term', v) },
          { id: 'archived', label: 'Status', icon: Archive, options: ARCHIVED_OPTIONS, value: t.filters.archived?.[0] ?? '', onChange: (v) => t.setFilter('archived', v) },
        ]}
        onClearFilters={t.reset}
        sorting={t.sorting}
        onSortingChange={t.setSorting}
        manualSorting
        storageKey="courses"
        actions={
          <SegmentedControl
            aria-label="View"
            value={view}
            onValueChange={setView}
            options={[
              { value: 'table', label: 'Table', icon: List },
              { value: 'grid', label: 'Cards', icon: LayoutGrid },
            ]}
          />
        }
        renderBody={
          view === 'grid'
            ? (list, { loading }) => (
                <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
                  {loading ? [0, 1, 2].map((i) => <CourseCardSkeleton key={i} />) : list.map((c) => <TeacherCourseCard key={c.id} course={c} />)}
                </div>
              )
            : undefined
        }
        empty={
          filtered
            ? undefined
            : {
                icon: BookOpen,
                title: canCreate ? 'Create your first course' : 'No courses yet',
                description: canCreate ? 'Students join with the code you get after creating it. You can also add them by email or CSV.' : 'Teachers have not created any courses yet.',
                action: canCreate ? (
                  <Button icon={Plus} onClick={() => setCreating(true)}>
                    New course
                  </Button>
                ) : undefined,
              }
        }
        onRowClick={(r) => navigate(`/courses/${r.id}`)}
        pagination={{ page: t.page, pageSize: t.pageSize, total: total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
        getRowId={(r) => String(r.id)}
      />
      {canCreate ? <CourseFormSheet open={creating} onOpenChange={setCreating} /> : null}
    </PageContainer>
  )
}
