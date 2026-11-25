import { UserMinus, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { formatCount, formatDate, formatScore } from '@/core/format'
import { errorMessage } from '@/core/query'
import { Avatar, Button, ConfirmDialog, DataTable, useTableState } from '@/shared/ui'
import { AddStudentsSheet } from '../components/AddStudentsSheet'
import { useCourseStudents, useUnenrol } from '../hooks/useCourses'

/** Course roster (server mode): search, sort, unenrol; owner adds students by email or CSV. */
export function StudentsTab({ courseId, canManage }) {
  const t = useTableState({ prefix: 's_', defaultSort: { id: 'name', desc: false } })
  const q = useCourseStudents(courseId, t.params)
  const unenrol = useUnenrol(courseId)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(null)

  const columns = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Student',
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar name={row.original.name} size="sm" />
            <span className="min-w-0">
              <span className="block truncate font-medium text-ink">{row.original.name}</span>
              <span className="block truncate text-xs text-ink-subtle lg:hidden">{row.original.email}</span>
            </span>
          </span>
        ),
      },
      { accessorKey: 'email', header: 'Email', meta: { hideBelow: 'lg', hideInCard: true }, cell: ({ getValue }) => <span className="truncate text-ink-muted">{getValue()}</span> },
      { accessorKey: 'student_no', header: 'Student no.', cell: ({ getValue }) => <span className="whitespace-nowrap font-mono text-13 text-ink-muted">{getValue() ?? '—'}</span> },
      { accessorKey: 'submissions_count', header: 'Submissions', enableSorting: false, meta: { align: 'end' }, cell: ({ getValue }) => <span className="tabular-nums">{formatCount(getValue() ?? 0)}</span> },
      {
        accessorKey: 'average_score',
        header: 'Average',
        enableSorting: false,
        meta: { align: 'end', label: 'Average score' },
        cell: ({ getValue }) => (getValue() === null || getValue() === undefined ? <span className="text-ink-subtle">—</span> : <span className="font-medium tabular-nums">{formatScore(getValue())}</span>),
      },
      { accessorKey: 'joined_at', header: 'Joined', meta: { hideBelow: 'md' }, cell: ({ getValue }) => <span className="whitespace-nowrap text-ink-muted">{formatDate(getValue())}</span> },
    ],
    [],
  )

  const addButton = canManage ? (
    <Button size="sm" icon={UserPlus} onClick={() => setAdding(true)}>
      Add students
    </Button>
  ) : null

  return (
    <>
      <DataTable
        label="Students"
        title="Students"
        description="Average is the mean final score across this course's graded work."
        total={q.data?.meta?.total}
        columns={columns}
        data={q.data?.data}
        loading={q.isFetching}
        error={q.error ? errorMessage(q.error) : undefined}
        onRetry={q.refetch}
        search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search name, email or student no.' }}
        onClearFilters={t.reset}
        sorting={t.sorting}
        onSortingChange={t.setSorting}
        manualSorting
        storageKey="course-students"
        exportable="students"
        actions={addButton}
        rowActions={canManage ? (r) => [{ label: 'Remove from course', icon: UserMinus, danger: true, onSelect: () => setRemoving(r) }] : undefined}
        empty={{
          icon: Users,
          title: 'No students yet',
          description: canManage ? 'Share the join code, or add students by email or CSV.' : 'Nobody has joined this course yet.',
          action: addButton,
        }}
        pagination={{ page: t.page, pageSize: t.pageSize, total: q.data?.meta?.total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
        getRowId={(r) => String(r.id)}
      />
      {canManage ? (
        <>
          <AddStudentsSheet open={adding} onOpenChange={setAdding} courseId={courseId} />
          <ConfirmDialog
            open={Boolean(removing)}
            onOpenChange={(o) => !o && setRemoving(null)}
            title={removing ? `Remove ${removing.name}?` : ''}
            description="They lose access to this course. Their submissions, receipts and grades stay on record, and you can add them again later."
            confirmLabel="Remove student"
            icon={UserMinus}
            loading={unenrol.isPending}
            onConfirm={() =>
              unenrol.mutate(removing.id, {
                onSuccess: () => {
                  toast.success(`${removing.name} removed`, { description: 'Their submissions are kept.' })
                  setRemoving(null)
                },
                onError: (e) => toast.error(e.message),
              })
            }
          />
        </>
      ) : null}
    </>
  )
}
