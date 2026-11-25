import {
  addDays,
  addMonths,
  endOfMonth,
  format,
  isSameDay,
  isSameMonth,
  isValid,
  parse,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { cn } from '@/shared/lib/cn'
import { CONTROL_HEIGHT } from './Button'
import { Field, controlClass, describedBy } from './Field'
import { Popover, PopoverContent, PopoverTrigger } from './Popover'
import { Select } from './Select'

const DAY = 'yyyy-MM-dd'
const parseDay = (v) => {
  if (!v) return null
  const d = parse(v, DAY, new Date())
  return isValid(d) ? d : null
}
const parseIso = (v) => {
  if (!v) return null
  const d = v instanceof Date ? v : parseISO(v)
  return isValid(d) ? d : null
}
const dayKey = (d) => format(d, DAY)

/** One month grid, Monday first. Arrow keys move by day/week, PageUp/PageDown by month, Enter picks. */
function Calendar({ selected, onPick, min, max }) {
  const today = new Date()
  const [month, setMonth] = useState(() => startOfMonth(selected ?? today))
  const [focusDay, setFocusDay] = useState(() => selected ?? today)
  const gridRef = useRef(null)
  const keyboard = useRef(false)

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 })
    return Array.from({ length: 42 }, (_, i) => addDays(start, i))
  }, [month])

  const disabled = (d) => Boolean((min && dayKey(d) < dayKey(min)) || (max && dayKey(d) > dayKey(max)))

  useEffect(() => {
    if (!keyboard.current) return
    gridRef.current?.querySelector(`[data-day="${dayKey(focusDay)}"]`)?.focus()
  }, [focusDay, month])

  const moveFocus = (next) => {
    keyboard.current = true
    setFocusDay(next)
    if (!isSameMonth(next, month)) setMonth(startOfMonth(next))
  }

  const onKeyDown = (e) => {
    const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (map[e.key] !== undefined) {
      e.preventDefault()
      moveFocus(addDays(focusDay, map[e.key]))
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault()
      moveFocus(addMonths(focusDay, e.key === 'PageUp' ? -1 : 1))
    }
  }

  const nav =
    'relative inline-flex size-8 items-center justify-center rounded-md text-ink-muted touch-target transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-30 coarse:size-10'

  return (
    <div className="w-[284px] max-w-full p-3">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          className={nav}
          disabled={Boolean(min && endOfMonth(addMonths(month, -1)) < min)}
          onClick={() => setMonth((m) => addMonths(m, -1))}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <p className="font-display text-sm font-semibold text-ink" aria-live="polite">
          {format(month, 'MMMM yyyy')}
        </p>
        <button type="button" aria-label="Next month" className={nav} disabled={Boolean(max && addMonths(month, 1) > max)} onClick={() => setMonth((m) => addMonths(m, 1))}>
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div ref={gridRef} role="grid" aria-label={format(month, 'MMMM yyyy')} onKeyDown={onKeyDown} className="grid grid-cols-7 gap-y-0.5 text-center">
        {days.slice(0, 7).map((d) => (
          <span key={`w${dayKey(d)}`} role="columnheader" aria-label={format(d, 'EEEE')} className="pb-1 text-2xs font-semibold uppercase text-ink-subtle">
            {format(d, 'EEEEE')}
          </span>
        ))}
        {days.map((d) => {
          const on = selected && isSameDay(d, selected)
          const outside = !isSameMonth(d, month)
          const isToday = isSameDay(d, today)
          const focusable = isSameDay(d, focusDay)
          return (
            <span key={dayKey(d)} role="gridcell" className="flex justify-center">
              <button
                type="button"
                data-day={dayKey(d)}
                tabIndex={focusable ? 0 : -1}
                disabled={disabled(d)}
                aria-pressed={Boolean(on)}
                aria-label={format(d, 'EEEE d MMMM yyyy')}
                aria-current={isToday ? 'date' : undefined}
                onClick={() => onPick(d)}
                className={cn(
                  'inline-flex size-9 items-center justify-center rounded-md text-13 tabular-nums transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action disabled:pointer-events-none disabled:opacity-30 coarse:size-10',
                  on ? 'bg-action font-semibold text-on-action' : outside ? 'text-ink-subtle hover:bg-surface-hover' : 'text-ink hover:bg-surface-hover',
                  isToday && !on && 'font-semibold text-action ring-1 ring-inset ring-action-line',
                )}
              >
                {format(d, 'd')}
              </button>
            </span>
          )
        })}
      </div>
    </div>
  )
}

const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h).padStart(2, '0'), label: String(h).padStart(2, '0') }))
const MINUTES = Array.from({ length: 12 }, (_, i) => ({ value: String(i * 5).padStart(2, '0'), label: String(i * 5).padStart(2, '0') }))

function Trigger({ id, text, placeholder, invalid, disabled, size, hint, error, onClear, ...rest }) {
  return (
    <div className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(
          controlClass(invalid),
          CONTROL_HEIGHT[size],
          'flex items-center gap-2 text-left data-[state=open]:border-action data-[state=open]:ring-[3px] data-[state=open]:ring-action-line',
          onClear && 'pr-9',
        )}
        {...rest}
      >
        <CalendarDays className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
        <span className={cn('min-w-0 flex-1 truncate', !text && 'text-ink-subtle')}>{text || placeholder}</span>
      </button>
      {onClear ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear date"
          className="absolute right-1.5 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded text-ink-subtle touch-target hover:bg-surface-hover hover:text-ink coarse:size-9"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}

/**
 * Pick a day (never the native input). Value "YYYY-MM-DD" or "".
 *   <DatePicker label="Start" value={day} onChange={setDay} min={new Date()} />
 * Controller-friendly: `{...field}` works (value + onChange).
 */
export function DatePicker({ value, onChange, label, hint, error, required, min, max, placeholder = 'Pick a date', clearable, disabled, size = 'md', id: idProp, className }) {
  const autoId = useId()
  const id = idProp ?? autoId
  const [open, setOpen] = useState(false)
  const selected = parseDay(value)
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Trigger
            id={id}
            text={selected ? format(selected, 'EEE d MMM yyyy') : ''}
            placeholder={placeholder}
            invalid={Boolean(error)}
            disabled={disabled}
            size={size}
            hint={hint}
            error={error}
            onClear={clearable && selected ? () => onChange('') : undefined}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="p-0">
          <Calendar
            selected={selected}
            min={min}
            max={max}
            onPick={(d) => {
              onChange(dayKey(d))
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
    </Field>
  )
}

/**
 * Pick a day and a time (5-minute steps) in the user's time zone. Value / onChange: ISO-8601 UTC string or "".
 *   <DateTimePicker label="Due" value={dueAt} onChange={setDueAt} defaultTime="23:59" />
 */
export function DateTimePicker({
  value,
  onChange,
  label,
  hint,
  error,
  required,
  min,
  max,
  placeholder = 'Pick date and time',
  defaultTime = '23:59',
  clearable,
  disabled,
  size = 'md',
  id: idProp,
  className,
}) {
  const autoId = useId()
  const id = idProp ?? autoId
  const [open, setOpen] = useState(false)
  const current = parseIso(value)
  const [hh, mm] = current ? [format(current, 'HH'), format(current, 'mm')] : defaultTime.split(':')

  const emit = (day, h, m) => {
    const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(h), Number(m), 0, 0)
    onChange(d.toISOString())
  }
  const minuteOptions = MINUTES.some((o) => o.value === mm) ? MINUTES : [...MINUTES, { value: mm, label: mm }].sort((a, b) => a.value.localeCompare(b.value))

  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Trigger
            id={id}
            text={current ? format(current, 'EEE d MMM yyyy, HH:mm') : ''}
            placeholder={placeholder}
            invalid={Boolean(error)}
            disabled={disabled}
            size={size}
            hint={hint}
            error={error}
            onClear={clearable && current ? () => onChange('') : undefined}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="p-0">
          <Calendar selected={current} min={min} max={max} onPick={(d) => emit(d, hh, mm)} />
          <div className="flex items-center gap-2 border-t border-line px-3 py-2.5">
            <span className="mr-auto text-13 font-medium text-ink-muted">Time</span>
            <Select aria-label="Hour" size="sm" className="w-[68px]" options={HOURS} value={hh} onValueChange={(h) => emit(current ?? new Date(), h, mm)} />
            <span className="text-ink-subtle">:</span>
            <Select aria-label="Minute" size="sm" className="w-[68px]" options={minuteOptions} value={mm} onValueChange={(m) => emit(current ?? new Date(), hh, m)} />
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2">
            <button
              type="button"
              className="rounded px-2 py-1 text-xs font-semibold text-action hover:bg-action-soft"
              onClick={() => emit(current ?? new Date(), '23', '59')}
            >
              End of day
            </button>
            <button type="button" className="rounded px-2.5 py-1 text-xs font-semibold text-ink hover:bg-surface-hover" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </Field>
  )
}
