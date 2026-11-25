import { format, parseISO, subDays } from 'date-fns'
import { CalendarRange, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { formatDate } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { Button } from './Button'
import { DatePicker } from './DatePicker'
import { Popover, PopoverContent, PopoverTrigger } from './Popover'

const day = (d) => format(d, 'yyyy-MM-dd')
const PRESETS = [
  { label: 'Today', days: 0 },
  { label: 'Last 7 days', days: 6 },
  { label: 'Last 30 days', days: 29 },
]

const summary = (from, to) => {
  if (from && to) return from === to ? formatDate(from, 'd MMM') : `${formatDate(from, 'd MMM')} – ${formatDate(to, 'd MMM')}`
  if (from) return `From ${formatDate(from, 'd MMM')}`
  return `Until ${formatDate(to, 'd MMM')}`
}

/**
 * A toolbar chip for a day range (sits next to DataTable filter chips, same look). Values are "YYYY-MM-DD" or "".
 *   <DateRangeFilter label="Date" from={from} to={to} onChange={({ from, to }) => …} />
 * Presets cover the common ranges; From/To pickers handle the rest (To can't be before From).
 */
export function DateRangeFilter({ label = 'Date', from = '', to = '', onChange, className }) {
  const [open, setOpen] = useState(false)
  const [today] = useState(() => new Date())
  const active = Boolean(from || to)
  const set = (next) => onChange({ from, to, ...next })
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
            {active ? <CalendarRange className="size-3.5 shrink-0" aria-hidden="true" /> : <Plus className="size-3.5 shrink-0" aria-hidden="true" />}
            <span className="shrink-0">{label}</span>
            {active ? (
              <>
                <span aria-hidden="true" className="h-3.5 w-px bg-action-line" />
                <span className="min-w-0 max-w-[180px] truncate font-semibold">{summary(from, to)}</span>
              </>
            ) : null}
          </button>
        </PopoverTrigger>
        {active ? (
          <button
            type="button"
            onClick={() => onChange({ from: '', to: '' })}
            aria-label={`Clear ${label}`}
            className="relative mr-1 inline-flex size-5 shrink-0 items-center justify-center rounded touch-target hover:bg-action-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action coarse:size-9"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </span>
      <PopoverContent className="w-72 p-0">
        <p className="border-b border-line px-3 py-2 text-2xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">{label}</p>
        <div className="flex flex-wrap gap-1.5 border-b border-line p-3">
          {PRESETS.map((p) => {
            const range = { from: day(subDays(today, p.days)), to: day(today) }
            const on = from === range.from && to === range.to
            return (
              <Button
                key={p.label}
                size="sm"
                variant={on ? 'soft' : 'secondary'}
                aria-pressed={on}
                onClick={() => {
                  onChange(range)
                  setOpen(false)
                }}
              >
                {p.label}
              </Button>
            )
          })}
        </div>
        <div className="grid gap-3 p-3">
          <DatePicker label="From" size="sm" value={from} max={to ? parseISO(to) : today} clearable onChange={(v) => set({ from: v })} />
          <DatePicker label="To" size="sm" value={to} min={from ? parseISO(from) : undefined} max={today} clearable onChange={(v) => set({ to: v })} />
        </div>
      </PopoverContent>
    </Popover>
  )
}
