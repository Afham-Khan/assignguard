import { ClipboardList, Download, MoveHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { formatDate, formatPercent, formatScore } from '@/core/format'
import { errorMessage } from '@/core/query'
import { cn } from '@/shared/lib/cn'
import { downloadFile } from '@/shared/lib/download'
import { Avatar, Button, Card, EmptyState, ErrorState, Skeleton, Tooltip } from '@/shared/ui'
import { useGradebook } from '../hooks/useCourses'

/** Cell look per status (released grade · graded, not released · submitted · missing · not due yet). */
const cellLook = (cell) => {
  if (cell.final_score !== null && cell.final_score !== undefined) {
    return cell.released
      ? { cls: 'bg-success-soft text-success', label: formatScore(cell.final_score), tip: 'Released' }
      : { cls: 'bg-action-soft text-action', label: formatScore(cell.final_score), tip: 'Graded, not released yet' }
  }
  switch (cell.status) {
    case 'submitted':
      return { cls: 'bg-info-soft text-info', label: 'To grade', tip: 'Submitted, waiting for a grade' }
    case 'graded':
    case 'returned':
      return { cls: 'bg-action-soft text-action', label: 'Graded', tip: 'Graded' }
    case 'missing':
      return { cls: 'bg-danger-soft text-danger', label: 'Missing', tip: 'Not submitted and the deadline has passed' }
    case 'not_required':
      return { cls: 'text-ink-subtle', label: '—', tip: 'Not required: joined after this closed' }
    default:
      return { cls: 'text-ink-subtle', label: '—', tip: 'Not submitted yet (still open)' }
  }
}

const LEGEND = [
  { cls: 'bg-success-soft ring-success', label: 'Released' },
  { cls: 'bg-action-soft ring-action', label: 'Graded, not released' },
  { cls: 'bg-info-soft ring-info', label: 'Submitted, to grade' },
  { cls: 'bg-danger-soft ring-danger', label: 'Missing' },
]

const stickyCol = 'sticky-safe left-0 z-[1] bg-surface'

function GradebookSkeleton() {
  return (
    <div className="p-5" role="status" aria-label="Loading gradebook">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-line py-3 last:border-b-0">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="h-4 w-40" />
          <div className="ml-auto flex gap-3">
            {[0, 1, 2, 3].map((j) => (
              <Skeleton key={j} className="h-6 w-14 max-sm:hidden" />
            ))}
            <Skeleton className="h-6 w-14" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Students × assignments matrix. Scrolls sideways inside its own frame; the name column stays put. */
export function GradebookTab({ courseId, course }) {
  const q = useGradebook(courseId)
  const [exporting, setExporting] = useState(false)
  const g = q.data
  const assignments = g?.assignments ?? []
  const students = g?.students ?? []

  const exportCsv = async () => {
    setExporting(true)
    const res = await downloadFile({ url: `/courses/${courseId}/gradebook/export`, fallbackName: `${course?.code ?? 'course'}-gradebook.csv` })
    setExporting(false)
    if (res.ok) toast.success('Gradebook exported', { description: res.name })
    else toast.error(res.message)
  }

  const classAverage = (() => {
    const p = students.map((s) => s.total?.percent).filter((v) => v !== null && v !== undefined)
    return p.length ? p.reduce((a, b) => a + b, 0) / p.length : null
  })()

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-ink">Gradebook</h2>
          <p className="mt-0.5 text-13 text-ink-muted">Final scores after late penalties. Totals count graded work only.</p>
        </div>
        <Button variant="secondary" size="sm" icon={Download} loading={exporting} onClick={exportCsv} disabled={!students.length}>
          Export CSV
        </Button>
      </div>
      {q.isPending ? (
        <GradebookSkeleton />
      ) : q.isError ? (
        <ErrorState description={errorMessage(q.error)} onRetry={q.refetch} retrying={q.isFetching} />
      ) : !students.length || !assignments.length ? (
        <EmptyState
          compact
          icon={ClipboardList}
          tone="neutral"
          title={!students.length ? 'No students enrolled' : 'No published assignments'}
          description={!students.length ? 'Grades appear here once students join and submit.' : 'Publish an assignment to start the gradebook. Drafts are not shown.'}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-2.5 text-xs text-ink-muted">
            {LEGEND.map((l) => (
              <span key={l.label} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={cn('size-2.5 rounded-sm ring-1 ring-inset', l.cls)} />
                {l.label}
              </span>
            ))}
            {assignments.length > 2 ? (
              <span className="inline-flex items-center gap-1.5 text-ink-subtle lg:hidden">
                <MoveHorizontal className="size-3.5" aria-hidden="true" /> Scroll sideways for every assignment
              </span>
            ) : null}
          </div>
          <div className="max-w-full overflow-x-auto overscroll-x-contain" tabIndex={0} role="region" aria-label="Gradebook table, scrolls horizontally">
            <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
              <caption className="sr-only">Gradebook for {g.course?.code}</caption>
              <thead>
                <tr className="text-left text-xs font-medium text-ink-muted">
                  <th scope="col" className={cn(stickyCol, 'min-w-[180px] border-b border-r border-line bg-surface-sunk px-4 py-2.5 sm:min-w-[220px] sm:px-5')}>
                    Student
                  </th>
                  {assignments.map((a) => (
                    <th key={a.id} scope="col" className="max-w-[160px] border-b border-line bg-surface-sunk px-3 py-2.5 text-right align-bottom">
                      <Link to={`/assignments/${a.id}`} className="block truncate font-semibold text-ink hover:text-action coarse:-my-3.5 coarse:py-3.5" title={a.title}>
                        {a.title}
                      </Link>
                      <span className="block font-normal text-ink-subtle">
                        /{formatScore(a.max_points)} · {formatDate(a.due_at, 'd MMM')}
                      </span>
                    </th>
                  ))}
                  <th scope="col" className="border-b border-l border-line bg-surface-sunk px-4 py-2.5 text-right sm:px-5">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className="group">
                    <th scope="row" className={cn(stickyCol, 'border-b border-r border-line px-4 py-2 text-left font-normal group-hover:bg-surface-hover sm:px-5')}>
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={s.name} size="sm" className="max-sm:hidden" />
                        <span className="min-w-0">
                          <span className="block max-w-[180px] truncate font-medium text-ink">{s.name}</span>
                          <span className="block font-mono text-xs text-ink-subtle">{s.student_no ?? s.email}</span>
                        </span>
                      </span>
                    </th>
                    {s.cells.map((cell) => {
                      const look = cellLook(cell)
                      return (
                        <td key={cell.assignment_id} className="border-b border-line px-3 py-2 text-right group-hover:bg-surface-hover">
                          <Tooltip content={`${look.tip}${cell.is_late ? ' · late' : ''}`}>
                            <span tabIndex={-1} className={cn('relative inline-flex h-7 min-w-[64px] items-center justify-end rounded-md px-2 text-13 font-medium tabular-nums', look.cls)}>
                              {look.label}
                              {cell.is_late ? <span aria-label="late" className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-warning ring-2 ring-surface" /> : null}
                            </span>
                          </Tooltip>
                        </td>
                      )
                    })}
                    <td className="border-b border-l border-line px-4 py-2 text-right group-hover:bg-surface-hover sm:px-5">
                      <span className="block font-display font-semibold tabular-nums text-ink">{formatPercent(s.total?.percent)}</span>
                      {s.total?.possible ? (
                        <span className="block whitespace-nowrap text-xs tabular-nums text-ink-subtle">
                          {formatScore(s.total?.earned)} / {formatScore(s.total?.possible)}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="text-xs text-ink-muted">
                  <th scope="row" className={cn(stickyCol, 'border-r border-line bg-surface-sunk px-4 py-2.5 text-left font-medium sm:px-5')}>
                    Class average
                  </th>
                  {assignments.map((a) => (
                    <td key={a.id} className="bg-surface-sunk px-3 py-2.5 text-right font-medium tabular-nums">
                      {a.average === null ? '—' : formatScore(a.average, a.max_points)}
                    </td>
                  ))}
                  <td className="border-l border-line bg-surface-sunk px-4 py-2.5 text-right font-semibold tabular-nums text-ink sm:px-5">{formatPercent(classAverage)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </Card>
  )
}
