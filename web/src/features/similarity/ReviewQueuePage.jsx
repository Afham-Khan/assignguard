import { BookOpen, ShieldCheck } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { formatPercent, formatSmartDate } from '@/core/format'
import { errorMessage } from '@/core/query'
import { PairCell } from '@/features/assignments/teacher/SimilarityTab'
import { useCourses } from '@/features/courses/hooks/useCourses'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Button, DataTable, PageHeader, ScoreBadge, useTableState } from '@/shared/ui'
import { useReviewQueue } from './hooks/useSimilarity'

/** Teacher: every pending match at or above its assignment's threshold, across active courses. */
export default function ReviewQueuePage() {
  const navigate = useNavigate()
  const t = useTableState({ filters: ['course_id'], defaultSort: { id: 'score', desc: true } })
  const params = useMemo(
    () => ({ page: t.params.page, per_page: t.params.per_page, search: t.params.search, sort: t.params.sort, direction: t.params.direction, course_id: t.filters.course_id?.[0] }),
    [t.params, t.filters],
  )
  const q = useReviewQueue(params)
  const courses = useCourses({ per_page: 100 })
  const courseOptions = (courses.data?.data ?? []).filter((c) => !c.is_archived).map((c) => ({ value: String(c.id), label: c.code, hint: c.title }))

  const columns = useMemo(
    () => [
      { id: 'pair', header: 'Pair', enableSorting: false, meta: { className: 'min-w-[300px]' }, cell: ({ row }) => <PairCell match={row.original} /> },
      { id: 'score', accessorKey: 'score', header: 'Score', meta: { align: 'end' }, cell: ({ row }) => <ScoreBadge score={row.original.score} threshold={row.original.assignment?.similarity_threshold ?? 40} showBand /> },
      {
        id: 'assignment',
        header: 'Assignment',
        enableSorting: false,
        meta: { hideBelow: 'md', exportValue: (m) => m.assignment?.title },
        cell: ({ row }) => (
          <span className="block min-w-0 max-w-[260px]">
            <span className="block max-w-[22rem] truncate text-ink" title={row.original.assignment?.title}>{row.original.assignment?.title}</span>
            <span className="block text-xs text-ink-subtle">
              {row.original.assignment?.course?.code} · flag at {row.original.assignment?.similarity_threshold}%
            </span>
          </span>
        ),
      },
      {
        id: 'coverage',
        header: 'Coverage A / B',
        enableSorting: false,
        meta: { align: 'end', hideBelow: 'xl' },
        cell: ({ row }) => (
          <span className="text-ink-muted">
            {formatPercent(row.original.a_coverage)} / {formatPercent(row.original.b_coverage)}
          </span>
        ),
      },
      { id: 'created_at', accessorKey: 'created_at', header: 'Found', meta: { hideBelow: 'lg' }, cell: ({ getValue }) => <span className="whitespace-nowrap text-ink-muted">{formatSmartDate(getValue())}</span> },
    ],
    [],
  )

  const total = q.data?.meta?.total
  return (
    <PageContainer>
      <PageHeader title="Review queue" subtitle="Matches at or above each assignment's flag threshold, waiting for your decision. Highest score first." />
      <DataTable
        label="Review queue"
        title="Pending matches"
        total={total}
        columns={columns}
        data={q.data?.data}
        loading={q.isFetching}
        error={q.error ? errorMessage(q.error) : null}
        onRetry={q.refetch}
        onRefresh={q.refetch}
        refreshing={q.isFetching}
        search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search a student' }}
        filters={[{ id: 'course_id', label: 'Course', icon: BookOpen, options: courseOptions, value: t.filters.course_id?.[0] ?? '', onChange: (v) => t.setFilter('course_id', v) }]}
        onClearFilters={t.reset}
        sorting={t.sorting}
        onSortingChange={t.setSorting}
        manualSorting
        storageKey="review-queue"
        pagination={{ page: t.page, pageSize: t.pageSize, total: total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
        onRowClick={(m) => navigate(`/similarity/${m.id}`)}
        getRowId={(m) => String(m.id)}
        mobileCard={(m) => (
          <div className="min-w-0 space-y-2">
            <PairCell match={m} />
            <div className="flex flex-wrap items-center gap-2 text-13 text-ink-muted">
              <ScoreBadge score={m.score} threshold={m.assignment?.similarity_threshold ?? 40} showBand />
              <span className="min-w-0 truncate">
                {m.assignment?.course?.code} · {m.assignment?.title}
              </span>
            </div>
          </div>
        )}
        empty={{
          icon: ShieldCheck,
          title: 'Queue is clear',
          description: 'No flagged match is waiting for a decision. New ones appear here when submissions cross a threshold.',
          action: (
            <Button asChild size="sm" variant="secondary">
              <Link to="/dashboard">Back to dashboard</Link>
            </Button>
          ),
        }}
      />
    </PageContainer>
  )
}
