import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

const SIZES = [10, 25, 50, 100]

/**
 * Server-mode table state kept in the URL (?page=2&per_page=50&search=ali&sort=name&direction=asc&status=late,graded),
 * so refresh, back and shared links keep the view. Feed `params` to the list query (ARCHITECTURE §3 list params).
 *
 *   const t = useTableState({ filters: ['status', 'flagged'], defaultSort: { id: 'last_submitted_at', desc: true } })
 *   const q = useQuery({ queryKey: submissionKeys.list(id, t.params), queryFn: …, placeholderData: keepPreviousData })
 *   <DataTable … search={{ value: t.search, onChange: t.setSearch }} sorting={t.sorting} onSortingChange={t.setSorting} manualSorting
 *     filters={[{ id: 'status', label: 'Status', multiple: true, options, value: t.filters.status, onChange: (v) => t.setFilter('status', v) }]}
 *     onClearFilters={t.reset}
 *     pagination={{ page: t.page, pageSize: t.pageSize, total: q.data?.meta?.total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }} />
 *
 * Filters are always arrays in `t.filters` and go to the API as `status[]=a&status[]=b` (apiRequest); single-choice filters pass `t.filters.x[0] ?? ''` as the chip value. `prefix` lets two tables share a page.
 */
export function useTableState({ filters: filterKeys = [], defaultPageSize = 25, defaultSort, prefix = '' } = {}) {
  const [sp, setSp] = useSearchParams()
  const k = (name) => `${prefix}${name}`

  const page = Math.max(1, Number(sp.get(k('page'))) || 1)
  const sizeParam = Number(sp.get(k('per_page')))
  const pageSize = SIZES.includes(sizeParam) ? sizeParam : defaultPageSize
  const search = sp.get(k('search')) ?? ''
  const sortId = sp.get(k('sort'))
  const direction = sp.get(k('direction'))
  const sorting = useMemo(
    () => (sortId ? [{ id: sortId, desc: direction === 'desc' }] : defaultSort ? [defaultSort] : []),
    [sortId, direction, defaultSort],
  )

  const filtersKey = filterKeys.map((f) => `${f}=${sp.get(k(f)) ?? ''}`).join('&')
  const filters = useMemo(
    () =>
      Object.fromEntries(
        filtersKey
          .split('&')
          .filter(Boolean)
          .map((pair) => {
            const [name, raw] = pair.split('=')
            return [name, raw ? raw.split(',') : []]
          }),
      ),
    [filtersKey],
  )

  const update = useCallback(
    (changes, resetPage = true) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev)
          Object.entries(changes).forEach(([name, value]) => {
            const key = `${prefix}${name}`
            const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)
            if (empty) next.delete(key)
            else next.set(key, Array.isArray(value) ? value.join(',') : String(value))
          })
          if (resetPage) next.delete(`${prefix}page`)
          return next
        },
        { replace: true },
      )
    },
    [setSp, prefix],
  )

  const setPage = useCallback((p) => update({ page: p > 1 ? p : '' }, false), [update])
  const setPageSize = useCallback((s) => update({ per_page: s === defaultPageSize ? '' : s }), [update, defaultPageSize])
  const setSearch = useCallback((v) => update({ search: v }), [update])
  const setFilter = useCallback((name, v) => update({ [name]: v }), [update])
  /** Several filters in one URL update: setFilters({ from: '2026-11-01', to: '2026-11-25' }). */
  const setFilters = useCallback((changes) => update(changes), [update])
  const setSorting = useCallback(
    (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      const first = next[0]
      update({ sort: first?.id ?? '', direction: first ? (first.desc ? 'desc' : 'asc') : '' })
    },
    [update, sorting],
  )
  const reset = useCallback(() => update(Object.fromEntries(['search', ...filterKeys].map((f) => [f, '']))), [update, filterKeys])

  const params = useMemo(() => {
    const p = { page, per_page: pageSize, search: search || undefined }
    if (sorting[0]) {
      p.sort = sorting[0].id
      p.direction = sorting[0].desc ? 'desc' : 'asc'
    }
    Object.entries(filters).forEach(([f, v]) => {
      if (v.length) p[f] = v
    })
    return p
  }, [page, pageSize, search, sorting, filters])

  return { page, pageSize, search, sorting, filters, params, setPage, setPageSize, setSearch, setFilter, setFilters, setSorting, reset }
}
