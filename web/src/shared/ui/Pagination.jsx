import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatCount } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { Select } from './Select'

const pageList = (page, pages) => {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages))
  const sorted = [...set].sort((a, b) => a - b)
  const out = []
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push('gap')
    out.push(p)
  })
  return out
}

/**
 * "1–25 of 312" + page buttons (+ rows-per-page when `onPageSizeChange` is given). DataTable uses it; so can any paged list.
 *   <Pagination page={t.page} pageSize={t.pageSize} total={meta?.total ?? 0} onPageChange={t.setPage} />
 */
export function Pagination({ page, pageSize, total, onPageChange, onPageSizeChange, pageSizes = [10, 25, 50, 100], className }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const btn =
    'inline-flex size-8 items-center justify-center rounded-md text-13 font-medium tabular-nums transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action disabled:pointer-events-none disabled:opacity-40 coarse:size-11'
  return (
    <nav aria-label="Pagination" className={cn('flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t border-line px-4 py-3 sm:px-5', className)}>
      <p className="text-13 tabular-nums text-ink-muted" aria-live="polite">
        {formatCount(from)}–{formatCount(to)} of {formatCount(total)}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {onPageSizeChange ? (
          <div className="flex items-center gap-2 text-13 text-ink-muted">
            <span className="hidden sm:inline">Rows per page</span>
            <Select
              aria-label="Rows per page"
              size="sm"
              className="w-[72px]"
              value={String(pageSize)}
              onValueChange={(v) => onPageSizeChange(Number(v))}
              options={pageSizes.map((s) => ({ value: String(s), label: String(s) }))}
            />
          </div>
        ) : null}
        <div className="flex items-center gap-0.5">
          <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className={cn(btn, 'text-ink-muted hover:bg-surface-hover hover:text-ink')}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          {pageList(page, pages).map((p, i) =>
            p === 'gap' ? (
              <span key={`g${i}`} className="w-6 text-center text-ink-subtle max-sm:hidden">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                aria-current={p === page ? 'page' : undefined}
                aria-label={`Page ${p}`}
                onClick={() => onPageChange(p)}
                className={cn(btn, p === page ? 'bg-action-soft font-semibold text-action ring-1 ring-inset ring-action-line' : 'text-ink hover:bg-surface-hover', p !== page && Math.abs(p - page) > 1 && 'max-sm:hidden')}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => onPageChange(page + 1)} className={cn(btn, 'text-ink-muted hover:bg-surface-hover hover:text-ink')}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  )
}
