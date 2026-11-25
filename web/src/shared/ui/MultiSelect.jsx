import { Check, ChevronDown, ListFilter, Plus, Search, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { cn } from '@/shared/lib/cn'
import { CONTROL_HEIGHT } from './Button'
import { Field, controlClass } from './Field'
import { Popover, PopoverContent, PopoverTrigger } from './Popover'

/** The checklist inside MultiSelect and FilterChip popovers (search appears from 8 options). */
function OptionList({ options, selected, onToggle, multiple, searchable }) {
  const [query, setQuery] = useState('')
  const showSearch = searchable ?? options.length > 7
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q)) : options
  }, [options, query])
  return (
    <>
      {showSearch ? (
        <div className="relative border-b border-line">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search options"
            className="h-10 w-full bg-transparent pl-9 pr-3 text-sm text-ink outline-none placeholder:text-ink-subtle"
          />
        </div>
      ) : null}
      <ul role="listbox" aria-multiselectable={multiple || undefined} className="max-h-72 overflow-y-auto p-1">
        {list.length === 0 ? <li className="px-3 py-6 text-center text-13 text-ink-subtle">No matches</li> : null}
        {list.map((o) => {
          const on = selected.includes(o.value)
          const OIcon = o.icon
          return (
            <li key={o.value} role="option" aria-selected={on}>
              <button
                type="button"
                disabled={o.disabled}
                onClick={() => onToggle(o.value)}
                className="flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm text-ink transition-colors duration-120 hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none disabled:opacity-50 coarse:min-h-11"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center border transition-colors',
                    multiple ? 'rounded-[4px]' : 'rounded-full',
                    on ? 'border-action bg-action text-on-action' : 'border-line-strong bg-surface',
                  )}
                >
                  {on ? multiple ? <Check className="size-3" strokeWidth={3} /> : <span className="size-1.5 rounded-full bg-on-action" /> : null}
                </span>
                {OIcon ? <OIcon className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" /> : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.label}</span>
                  {o.hint ? <span className="block truncate text-xs text-ink-subtle">{o.hint}</span> : null}
                </span>
                {o.count !== undefined ? <span className="text-xs tabular-nums text-ink-subtle">{o.count}</span> : null}
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

const summaryOf = (options, value, max = 2) => {
  const labels = options.filter((o) => value.includes(o.value)).map((o) => o.label)
  return labels.length <= max ? labels.join(', ') : `${labels.slice(0, max).join(', ')} +${labels.length - max}`
}

/**
 * Pick several. The trigger summarises: "PDF, DOCX +2".
 *   <MultiSelect label="Allowed file types" options={types} value={exts} onChange={setExts} />
 */
export function MultiSelect({ options, value = [], onChange, label, hint, error, placeholder = 'Select…', size = 'md', searchable, disabled, className, 'aria-label': ariaLabel }) {
  const id = useId()
  const toggle = (v) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <Popover>
        <PopoverTrigger asChild disabled={disabled}>
          <button
            id={id}
            type="button"
            aria-label={ariaLabel}
            className={cn(
              controlClass(Boolean(error)),
              CONTROL_HEIGHT[size],
              'flex items-center justify-between gap-2 text-left data-[state=open]:border-action data-[state=open]:ring-[3px] data-[state=open]:ring-action-line',
            )}
          >
            <span className={cn('min-w-0 flex-1 truncate', !value.length && 'text-ink-subtle')}>{value.length ? summaryOf(options, value) : placeholder}</span>
            {value.length ? <span className="rounded bg-action-soft px-1.5 text-xs font-semibold tabular-nums text-action">{value.length}</span> : null}
            <ChevronDown className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-0">
          <OptionList options={options} selected={value} onToggle={toggle} multiple searchable={searchable} />
          <div className="flex items-center justify-between gap-2 border-t border-line px-2 py-1.5">
            <span className="px-1 text-xs tabular-nums text-ink-subtle">{value.length} selected</span>
            <button type="button" onClick={() => onChange([])} disabled={!value.length} className="rounded px-2 py-1 text-xs font-semibold text-action hover:bg-action-soft disabled:opacity-40">
              Clear
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </Field>
  )
}

/**
 * A toolbar filter as a chip: dashed "+ Status" when off; tinted "Status | Late, Graded" with a clear (×) when on.
 *   <FilterChip label="Status" multiple options={…} value={statuses} onChange={setStatuses} />
 * Option: { value, label, hint?, icon?, count? }.
 */
export function FilterChip({ label, options, value, onChange, multiple = false, searchable, icon: IconCmp, className }) {
  const [open, setOpen] = useState(false)
  const selected = Array.isArray(value) ? value : value ? [value] : []
  const active = selected.length > 0
  const toggle = (v) => {
    if (multiple) onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v])
    else {
      onChange(selected[0] === v ? '' : v)
      setOpen(false)
    }
  }
  const clear = () => onChange(multiple ? [] : '')
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <span
        className={cn(
          'inline-flex h-8 max-w-full items-center rounded-md border text-13 font-medium transition-colors duration-150 coarse:h-11',
          active ? 'border-action-line bg-action-soft text-action' : 'border-dashed border-line-strong bg-surface text-ink-muted hover:border-ink-subtle hover:text-ink',
          className,
        )}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn('relative inline-flex h-full min-w-0 items-center gap-1.5 rounded-md pl-2.5 touch-target focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action', active ? 'pr-1.5' : 'pr-3')}
          >
            {active ? IconCmp ? <IconCmp className="size-3.5 shrink-0" aria-hidden="true" /> : <ListFilter className="size-3.5 shrink-0" aria-hidden="true" /> : <Plus className="size-3.5 shrink-0" aria-hidden="true" />}
            <span className="shrink-0">{label}</span>
            {active ? (
              <>
                <span aria-hidden="true" className="h-3.5 w-px bg-action-line" />
                <span className="min-w-0 max-w-[160px] truncate font-semibold">{summaryOf(options, selected, 1)}</span>
              </>
            ) : null}
          </button>
        </PopoverTrigger>
        {active ? (
          <button
            type="button"
            onClick={clear}
            aria-label={`Clear ${label}`}
            className="relative mr-1 inline-flex size-5 shrink-0 items-center justify-center rounded touch-target hover:bg-action-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action coarse:size-9"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </span>
      <PopoverContent className="w-64 p-0">
        <p className="border-b border-line px-3 py-2 text-2xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">{label}</p>
        <OptionList options={options} selected={selected} onToggle={toggle} multiple={multiple} searchable={searchable} />
        {multiple && active ? (
          <div className="flex justify-end border-t border-line px-2 py-1.5">
            <button type="button" onClick={clear} className="rounded px-2 py-1 text-xs font-semibold text-action hover:bg-action-soft">
              Clear
            </button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
