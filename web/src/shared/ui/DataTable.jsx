import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Columns3, Download, MoreHorizontal, RefreshCw, Rows3, Rows4, SearchX, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { formatCount } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { staggerStyle } from '@/shared/motion'
import { Button } from './Button'
import { Checkbox } from './Checkbox'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './DropdownMenu'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { IconButton } from './IconButton'
import { FilterChip } from './MultiSelect'
import { Popover, PopoverContent, PopoverTrigger } from './Popover'
import { SearchInput } from './SearchInput'
import { Select } from './Select'
import { Skeleton } from './Skeleton'

/**
 * The app's table. Every list is a DataTable (ARCHITECTURE §8). Everything is opt-in.
 *
 *   <DataTable label="Students" variant="card" title="Students" total={meta?.total}
 *     columns={columns} data={rows} loading={isPending} error={error?.message} onRetry={refetch}
 *     search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search name or student no.' }}
 *     filters={[{ id: 'status', label: 'Status', options, value: t.filters.status ?? [], onChange: (v) => t.setFilter('status', v), multiple: true }]}
 *     onClearFilters={t.reset} storageKey="course-students" selectable bulkActions={[…]} rowActions={(row) => […]}
 *     sorting={t.sorting} onSortingChange={t.setSorting} manualSorting
 *     pagination={{ page: t.page, pageSize: t.pageSize, total: meta?.total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
 *     onRowClick={(row) => navigate(…)} />
 *
 * Column meta: { align: 'end', className, hideBelow: 'md'|'lg'|'xl', label, exportValue(row), defaultHidden, hideInCard }.
 * Phones (< 640px) get cards built from the columns (first column = title); pass `mobileCard(row)` to draw your own.
 * `pagination="client"` pages loaded rows; `search={true}` filters loaded rows.
 */

const readPrefs = (key) => {
  if (!key) return {}
  try {
    return JSON.parse(window.localStorage.getItem(`ag-table:${key}`) ?? '{}')
  } catch {
    return {}
  }
}

const HIDE = { md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' }

const columnLabel = (col) => {
  const meta = col.columnDef.meta
  if (meta?.label) return meta.label
  const h = col.columnDef.header
  return typeof h === 'string' ? h : col.id
}

const csvCell = (v) => {
  let s = v == null ? '' : String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d[\d.,]*$/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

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

const CONTROLS = "a,button,input,select,textarea,label,[role='button'],[role='checkbox'],[role='menuitem'],[role='switch']"
const fromControl = (e) => {
  const hit = e.target.closest(CONTROLS)
  return Boolean(hit && hit !== e.currentTarget && e.currentTarget.contains(hit))
}
const rowKey = (e, row, onRowClick) => {
  if (!onRowClick || e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
  e.preventDefault()
  onRowClick(row)
}

export function DataTable(props) {
  const {
    columns,
    data,
    label,
    loading,
    error,
    onRetry,
    retrying,
    empty,
    onRowClick,
    getRowId,
    sorting: sortingProp,
    onSortingChange,
    manualSorting,
    mobileCard,
    renderBody,
    footer,
    skeletonRows = 6,
    className,
    title,
    description,
    total,
    search,
    searchPlaceholder = 'Search',
    filters,
    onClearFilters,
    toolbar,
    actions,
    onRefresh,
    refreshing,
    exportable,
    storageKey,
    selectable,
    bulkActions,
    rowActions,
    pagination,
    pageSizeOptions = [10, 25, 50, 100],
    defaultPageSize = 25,
    stickyHeader = true,
  } = props
  const hasToolbar = Boolean(title || search || filters?.length || toolbar || actions || onRefresh || exportable)
  const variant = props.variant ?? (hasToolbar ? 'card' : 'plain')
  const card = variant === 'card'
  const viewControls = props.viewControls ?? card

  const [localSorting, setLocalSorting] = useState([])
  const sorting = sortingProp ?? localSorting
  const [globalFilter, setGlobalFilter] = useState('')
  const [rowSelection, setRowSelection] = useState({})
  const [prefs] = useState(() => readPrefs(storageKey))
  const [density, setDensity] = useState(prefs.density ?? 'comfortable')
  const [visibility, setVisibility] = useState(() => {
    const v = {}
    columns.forEach((c) => {
      const id = c.id ?? c.accessorKey
      if (id && c.meta?.defaultHidden) v[id] = false
    })
    ;(prefs.hidden ?? []).forEach((id) => {
      v[id] = false
    })
    return v
  })
  const [clientPage, setClientPage] = useState({ pageIndex: 0, pageSize: defaultPageSize })

  useEffect(() => {
    if (!storageKey) return
    try {
      const hidden = Object.entries(visibility)
        .filter(([, on]) => on === false)
        .map(([id]) => id)
      window.localStorage.setItem(`ag-table:${storageKey}`, JSON.stringify({ hidden, density }))
    } catch {
      /* private mode */
    }
  }, [storageKey, visibility, density])

  const allColumns = useMemo(() => {
    const cols = []
    if (selectable) {
      cols.push({
        id: '__select',
        enableSorting: false,
        enableHiding: false,
        meta: { className: 'w-11', hideInCard: true },
        header: ({ table }) => (
          <Checkbox
            aria-label="Select all rows on this page"
            checked={table.getIsAllPageRowsSelected() ? true : table.getIsSomePageRowsSelected() ? 'indeterminate' : false}
            onCheckedChange={(v) => table.toggleAllPageRowsSelected(Boolean(v))}
          />
        ),
        cell: ({ row }) => (
          <span onClick={(e) => e.stopPropagation()} className="inline-flex">
            <Checkbox aria-label="Select row" checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(Boolean(v))} />
          </span>
        ),
      })
    }
    cols.push(...columns)
    if (rowActions) {
      cols.push({
        id: '__actions',
        enableSorting: false,
        enableHiding: false,
        meta: { className: 'w-12', align: 'end', hideInCard: true },
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => <RowMenu row={row.original} actions={typeof rowActions === 'function' ? rowActions(row.original) : rowActions} />,
      })
    }
    return cols
  }, [columns, selectable, rowActions])

  const clientPaged = pagination === 'client'
  const table = useReactTable({
    data: data ?? [],
    columns: allColumns,
    state: { sorting, columnVisibility: visibility, rowSelection, globalFilter, ...(clientPaged ? { pagination: clientPage } : {}) },
    onSortingChange: onSortingChange ?? setLocalSorting,
    onColumnVisibilityChange: setVisibility,
    onRowSelectionChange: setRowSelection,
    onGlobalFilterChange: setGlobalFilter,
    onPaginationChange: clientPaged ? setClientPage : undefined,
    enableRowSelection: Boolean(selectable),
    manualSorting,
    manualPagination: !clientPaged,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: manualSorting ? undefined : getSortedRowModel(),
    getFilteredRowModel: search === true ? getFilteredRowModel() : undefined,
    getPaginationRowModel: clientPaged ? getPaginationRowModel() : undefined,
    globalFilterFn: 'includesString',
    autoResetPageIndex: false,
  })

  // A new data set (other page, filters) starts with nothing selected.
  useEffect(() => setRowSelection({}), [data])
  // Client search jumps back to page 1.
  useEffect(() => {
    if (clientPaged) setClientPage((p) => (p.pageIndex ? { ...p, pageIndex: 0 } : p))
  }, [globalFilter, clientPaged])

  const rows = table.getRowModel().rows
  const leafColumns = table.getVisibleLeafColumns()
  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original)
  const clearSelection = () => setRowSelection({})

  const searchValue = search === true ? globalFilter : (search?.value ?? '')
  const activeFilters = (filters ?? []).filter((f) => (Array.isArray(f.value) ? f.value.length > 0 : Boolean(f.value)))
  const filtering = Boolean(searchValue) || activeFilters.length > 0
  const clearAll = () => {
    if (search === true) setGlobalFilter('')
    onClearFilters?.()
  }

  const hasRows = Boolean(data && data.length)
  const showError = Boolean(error) && !loading && !hasRows
  const showInlineError = Boolean(error) && !loading && hasRows
  const showEmpty = !loading && !showError && rows.length === 0
  const rowH = density === 'compact' ? 'h-10' : 'h-[52px] coarse:h-14'
  const cellPad = 'px-3 first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5'

  const exportCsv = () => {
    const cols = leafColumns.filter((c) => !c.id.startsWith('__'))
    const source = clientPaged || search === true ? table.getPrePaginationRowModel().rows : table.getCoreRowModel().rows
    const lines = [cols.map((c) => csvCell(columnLabel(c))).join(',')]
    source.forEach((r) => {
      lines.push(cols.map((c) => csvCell(c.columnDef.meta?.exportValue ? c.columnDef.meta.exportValue(r.original) : r.getValue(c.id))).join(','))
    })
    const blob = new Blob([`﻿${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${typeof exportable === 'string' ? exportable : 'export'}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const server = pagination && pagination !== 'client' ? pagination : null
  const pageInfo = clientPaged
    ? { page: clientPage.pageIndex + 1, pageSize: clientPage.pageSize, total: table.getPrePaginationRowModel().rows.length }
    : server
      ? { page: server.page, pageSize: server.pageSize, total: server.total ?? 0 }
      : null
  const goPage = (p) => (clientPaged ? setClientPage((s) => ({ ...s, pageIndex: p - 1 })) : server?.onPageChange(p))
  const setSize = (s) => {
    if (clientPaged) setClientPage({ pageIndex: 0, pageSize: s })
    else server?.onPageSizeChange?.(s)
  }

  const hideClass = (col) => (col.columnDef.meta?.hideBelow ? HIDE[col.columnDef.meta.hideBelow] : '')
  const chooserCols = table.getAllLeafColumns().filter((c) => c.getCanHide() && !c.id.startsWith('__'))
  const hiddenCount = chooserCols.filter((c) => !c.getIsVisible()).length

  const toolbarRow = hasToolbar ? (
    <div className="relative border-b border-line">
      <div className={cn('flex flex-col gap-3 px-4 pb-3 pt-4 sm:px-5', selectedRows.length > 0 && 'invisible')} aria-hidden={selectedRows.length > 0 || undefined}>
        {title || actions || onRefresh || exportable || viewControls ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="min-w-[min(100%,12rem)] flex-1">
              {title ? (
                <div className="flex min-w-0 items-baseline gap-2">
                  <h2 className="truncate font-display text-base font-semibold text-ink">{title}</h2>
                  {total !== undefined && total !== null ? <span className="shrink-0 text-13 tabular-nums text-ink-subtle">{formatCount(total)}</span> : null}
                </div>
              ) : null}
              {description ? <p className="mt-0.5 text-13 text-ink-muted">{description}</p> : null}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {onRefresh ? <IconButton icon={RefreshCw} label="Refresh" size="sm" onClick={onRefresh} disabled={refreshing} className={refreshing ? '[&>svg]:animate-spin' : undefined} /> : null}
              {exportable ? <IconButton icon={Download} label="Export CSV" size="sm" onClick={exportCsv} disabled={!rows.length} /> : null}
              {viewControls && chooserCols.length > 1 ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <IconButton icon={Columns3} label="Columns" size="sm" dot={hiddenCount > 0} />
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-60 p-1.5">
                    <div className="flex items-center justify-between px-2 pb-2 pt-1">
                      <p className="text-xs font-medium text-ink-subtle">
                        {chooserCols.length - hiddenCount} of {chooserCols.length} columns
                      </p>
                      {hiddenCount ? (
                        <button type="button" onClick={() => table.resetColumnVisibility(true)} className="rounded px-2 py-0.5 text-xs font-semibold text-action hover:bg-action-soft">
                          Show all
                        </button>
                      ) : null}
                    </div>
                    <ul className="max-h-72 overflow-y-auto">
                      {chooserCols.map((c) => {
                        const on = c.getIsVisible()
                        const locked = on && chooserCols.length - hiddenCount <= 1
                        return (
                          <li key={c.id}>
                            <Checkbox className="rounded-md px-2 py-1.5 hover:bg-surface-hover" label={columnLabel(c)} checked={on} disabled={locked} onCheckedChange={(v) => c.toggleVisibility(Boolean(v))} />
                          </li>
                        )
                      })}
                    </ul>
                  </PopoverContent>
                </Popover>
              ) : null}
              {viewControls ? (
                <IconButton
                  icon={density === 'compact' ? Rows3 : Rows4}
                  label={density === 'compact' ? 'Comfortable rows' : 'Compact rows'}
                  size="sm"
                  className="max-sm:hidden"
                  aria-pressed={density === 'compact'}
                  onClick={() => setDensity((d) => (d === 'compact' ? 'comfortable' : 'compact'))}
                />
              ) : null}
              {actions ? <div className="ml-1.5 flex items-center gap-2">{actions}</div> : null}
            </div>
          </div>
        ) : null}
        {search || filters?.length || toolbar ? (
          <div className="flex flex-wrap items-center gap-2">
            {search ? (
              <SearchInput
                value={searchValue}
                onValueChange={search === true ? setGlobalFilter : search.onChange}
                placeholder={(search !== true && search.placeholder) || searchPlaceholder}
                hotkey
                size="sm"
                containerClassName="sm:w-72"
              />
            ) : null}
            {filters?.map((f) => (
              <FilterChip key={f.id} label={f.label} options={f.options} value={f.value} onChange={f.onChange} multiple={f.multiple} icon={f.icon} />
            ))}
            {toolbar}
            {filtering && (onClearFilters || search === true) ? (
              <button type="button" onClick={clearAll} className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-13 font-medium text-ink-muted hover:bg-surface-hover hover:text-ink coarse:h-11">
                <X className="size-3.5" aria-hidden="true" />
                Clear all
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {selectedRows.length > 0 ? (
        <div className="absolute inset-0 flex animate-pop-in items-center gap-2 bg-action-soft px-4 sm:px-5">
          <IconButton icon={X} label="Clear selection" size="sm" onClick={clearSelection} tooltip={false} className="text-action hover:bg-action-line" />
          <p className="mr-auto font-display text-sm font-semibold tabular-nums text-action">{selectedRows.length} selected</p>
          {bulkActions?.map((a) => (
            <Button key={a.label} size="sm" variant={a.danger ? 'danger' : 'secondary'} icon={a.icon} onClick={() => a.onSelect(selectedRows, clearSelection)}>
              {a.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  ) : null

  const thead = (
    <thead>
      {table.getHeaderGroups().map((group) => (
        <tr key={group.id}>
          {group.headers.map((header) => {
            const meta = header.column.columnDef.meta
            const sortable = header.column.getCanSort()
            const dir = header.column.getIsSorted()
            const SortIcon = dir === 'asc' ? ArrowUp : dir === 'desc' ? ArrowDown : ChevronsUpDown
            return (
              <th
                key={header.id}
                scope="col"
                aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}
                className={cn(
                  'z-[2] h-10 whitespace-nowrap border-b border-line bg-surface-sunk text-xs font-medium text-ink-muted',
                  cellPad,
                  stickyHeader && 'lg:sticky-safe lg:top-[var(--topbar-h)]',
                  meta?.align === 'end' ? 'text-right' : 'text-left',
                  meta?.className,
                  hideClass(header.column),
                )}
              >
                {header.isPlaceholder ? null : sortable ? (
                  <button
                    type="button"
                    onClick={header.column.getToggleSortingHandler()}
                    className={cn(
                      'group/sort -mx-1.5 inline-flex h-7 items-center gap-1 rounded px-1.5 transition-colors duration-150 hover:bg-surface-hover hover:text-ink',
                      dir && 'text-ink',
                      meta?.align === 'end' && 'flex-row-reverse',
                    )}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    <SortIcon className={cn('size-3.5', !dir && 'opacity-40 group-hover/sort:opacity-100')} aria-hidden="true" />
                  </button>
                ) : (
                  flexRender(header.column.columnDef.header, header.getContext())
                )}
              </th>
            )
          })}
        </tr>
      ))}
    </thead>
  )

  const skeletonBody = (
    <tbody>
      {Array.from({ length: skeletonRows }, (_, i) => (
        <tr key={i}>
          {leafColumns.map((col, ci) => (
            <td key={col.id} className={cn(rowH, 'border-b border-line [tr:last-child>&]:border-b-0', cellPad, hideClass(col))}>
              <Skeleton className={cn('h-3.5', col.columnDef.meta?.align === 'end' ? 'ml-auto w-12' : ci === 0 ? 'w-4/5' : i % 2 ? 'w-1/2' : 'w-2/3')} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  )

  const body = (
    <tbody>
      {rows.map((row, i) => (
        <tr
          key={row.id}
          tabIndex={onRowClick ? 0 : undefined}
          onClick={onRowClick ? (e) => !fromControl(e) && onRowClick(row.original) : undefined}
          onKeyDown={onRowClick ? (e) => rowKey(e, row.original, onRowClick) : undefined}
          style={staggerStyle(i)}
          data-selected={row.getIsSelected() || undefined}
          className={cn(
            'animate-rise-in transition-colors duration-120 data-[selected]:bg-action-soft',
            onRowClick ? 'cursor-pointer hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-offset-[-2px]' : 'hover:bg-surface-sunk',
          )}
        >
          {row.getVisibleCells().map((cell) => {
            const meta = cell.column.columnDef.meta
            return (
              <td
                key={cell.id}
                className={cn(
                  rowH,
                  'border-b border-line py-2 text-ink [tr:last-child>&]:border-b-0',
                  cellPad,
                  meta?.align === 'end' ? 'whitespace-nowrap text-right tabular-nums' : 'text-left',
                  meta?.className,
                  hideClass(cell.column),
                )}
              >
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </td>
            )
          })}
        </tr>
      ))}
    </tbody>
  )

  const cardList = (
    <ul className="divide-y divide-line sm:hidden" aria-label={label} aria-busy={loading || undefined}>
      {loading && !rows.length
        ? Array.from({ length: Math.min(skeletonRows, 4) }, (_, i) => (
            <li key={i} className="flex flex-col gap-2 px-4 py-4">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3.5 w-3/4" />
            </li>
          ))
        : rows.map((row, i) => (
            <li key={row.id} className="animate-rise-in" style={staggerStyle(i)}>
              <MobileRow row={row} mobileCard={mobileCard} onRowClick={onRowClick} rowActions={rowActions} selectable={selectable} />
            </li>
          ))}
    </ul>
  )

  const pager =
    pageInfo && pageInfo.total > 0 && !showEmpty && !showError ? (
      <Pager info={pageInfo} sizes={pageSizeOptions} onPage={goPage} onSize={clientPaged || server?.onPageSizeChange ? setSize : undefined} />
    ) : null

  const content = (
    <>
      {toolbarRow}
      {showInlineError ? <ErrorState inline description={error} onRetry={onRetry} retrying={retrying} /> : null}
      {showError ? (
        <ErrorState compact description={typeof error === 'string' ? error : undefined} onRetry={onRetry} retrying={retrying} />
      ) : showEmpty ? (
        filtering ? (
          <EmptyState
            compact
            tone="neutral"
            icon={SearchX}
            title="No matches"
            description="Nothing matches this search or these filters."
            action={
              onClearFilters || search === true ? (
                <Button variant="secondary" size="sm" onClick={clearAll}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <EmptyState compact icon={empty?.icon} title={empty?.title ?? 'Nothing here yet'} description={empty?.description} action={empty?.action} />
        )
      ) : renderBody ? (
        <div className={cn('transition-opacity duration-150', loading && rows.length > 0 && 'opacity-60')} aria-busy={loading || undefined}>
          {renderBody(
            rows.map((r) => r.original),
            { loading: Boolean(loading && !rows.length) },
          )}
        </div>
      ) : (
        <>
          <div className={cn('relative max-sm:hidden', stickyHeader ? 'overflow-x-auto lg:overflow-x-visible' : 'overflow-x-auto')}>
            <table className={cn('w-full border-separate border-spacing-0 text-sm transition-opacity duration-150', loading && rows.length > 0 && 'opacity-60')} aria-busy={loading || undefined}>
              <caption className="sr-only">{label}</caption>
              {thead}
              {loading && !rows.length ? skeletonBody : body}
            </table>
          </div>
          {cardList}
        </>
      )}
      {pager}
      {footer && !showError && !showEmpty ? <div className="border-t border-line px-4 sm:px-5">{footer}</div> : null}
    </>
  )

  if (!card) return <div className={cn('min-w-0', className)}>{content}</div>
  return <section className={cn('min-w-0 rounded-xl border border-line bg-surface shadow-card [overflow:clip]', className)}>{content}</section>
}

function RowMenu({ row, actions }) {
  if (!actions?.length) return null
  return (
    <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="inline-flex">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton icon={MoreHorizontal} label="Row actions" size="xs" tooltip={false} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actions.map((a, i) => (
            <span key={a.label}>
              {a.separated && i > 0 ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem icon={a.icon} danger={a.danger} disabled={a.disabled} onSelect={() => a.onSelect(row)}>
                {a.label}
              </DropdownMenuItem>
            </span>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}

/** Phone row: the caller's card, or one built from the columns (first column as the title, then label · value pairs). */
function MobileRow({ row, mobileCard, onRowClick, rowActions, selectable }) {
  const cells = row.getVisibleCells().filter((c) => !c.column.id.startsWith('__') && !c.column.columnDef.meta?.hideInCard)
  const [lead, ...rest] = cells
  const actions = rowActions ? (typeof rowActions === 'function' ? rowActions(row.original) : rowActions) : []
  const auto = (
    <div className="min-w-0 flex-1">
      <div className="min-w-0 text-sm font-medium text-ink [&_*]:max-w-full">{lead ? flexRender(lead.column.columnDef.cell, lead.getContext()) : null}</div>
      {rest.length ? (
        <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-13">
          {rest.slice(0, 5).map((c) => (
            <div key={c.id} className="contents">
              <dt className="text-ink-subtle">{columnLabel(c.column)}</dt>
              <dd className={cn('min-w-0 text-ink [&>*]:max-w-full', c.column.columnDef.meta?.align === 'end' && 'tabular-nums')}>{flexRender(c.column.columnDef.cell, c.getContext())}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  )
  const inner = mobileCard ? <div className="min-w-0 flex-1">{mobileCard(row.original)}</div> : auto
  return (
    <div className={cn('flex min-h-14 items-start gap-3 px-4 py-3.5', row.getIsSelected() && 'bg-action-soft')}>
      {selectable ? (
        <span className="pt-0.5">
          <Checkbox aria-label="Select row" checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(Boolean(v))} />
        </span>
      ) : null}
      {onRowClick ? (
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => !fromControl(e) && onRowClick(row.original)}
          onKeyDown={(e) => rowKey(e, row.original, onRowClick)}
          className="-m-1 flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md p-1 text-left focus-visible:outline-offset-0"
        >
          {inner}
          <ChevronRight className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
        </div>
      ) : (
        inner
      )}
      {actions.length ? <RowMenu row={row.original} actions={actions} /> : null}
    </div>
  )
}

function Pager({ info, sizes, onPage, onSize }) {
  const pages = Math.max(1, Math.ceil(info.total / info.pageSize))
  const from = info.total === 0 ? 0 : (info.page - 1) * info.pageSize + 1
  const to = Math.min(info.total, info.page * info.pageSize)
  const btn =
    'inline-flex size-8 items-center justify-center rounded-md text-13 font-medium tabular-nums transition-colors duration-120 disabled:pointer-events-none disabled:opacity-40 coarse:size-10'
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t border-line px-4 py-3 sm:px-5">
      <p className="text-13 tabular-nums text-ink-muted" aria-live="polite">
        {formatCount(from)}–{formatCount(to)} of {formatCount(info.total)}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {onSize ? (
          <div className="flex items-center gap-2 text-13 text-ink-muted">
            <span className="hidden sm:inline">Rows per page</span>
            <Select aria-label="Rows per page" size="sm" className="w-[72px]" value={String(info.pageSize)} onValueChange={(v) => onSize(Number(v))} options={sizes.map((s) => ({ value: String(s), label: String(s) }))} />
          </div>
        ) : null}
        <div className="flex items-center gap-0.5">
          <button type="button" aria-label="Previous page" disabled={info.page <= 1} onClick={() => onPage(info.page - 1)} className={cn(btn, 'text-ink-muted hover:bg-surface-hover hover:text-ink')}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          {pageList(info.page, pages).map((p, i) =>
            p === 'gap' ? (
              <span key={`g${i}`} className="w-6 text-center text-ink-subtle max-sm:hidden">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                aria-current={p === info.page ? 'page' : undefined}
                aria-label={`Page ${p}`}
                onClick={() => onPage(p)}
                className={cn(btn, p === info.page ? 'bg-action-soft font-semibold text-action ring-1 ring-inset ring-action-line' : 'text-ink hover:bg-surface-hover', p !== info.page && Math.abs(p - info.page) > 1 && 'max-sm:hidden')}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" aria-label="Next page" disabled={info.page >= pages} onClick={() => onPage(info.page + 1)} className={cn(btn, 'text-ink-muted hover:bg-surface-hover hover:text-ink')}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  )
}
