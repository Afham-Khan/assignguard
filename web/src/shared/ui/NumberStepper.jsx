import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'
import { cn } from '@/shared/lib/cn'
import { Field, describedBy } from './Field'

/**
 * A small whole-number value with − / + buttons (attempts, counts). Keyboard: type, or arrow keys.
 *   <NumberStepper label="Attempts" min={1} max={10} value={n} onChange={setN} suffix="attempts" />
 */
export function NumberStepper({ label, hint, error, value, onChange, min = 0, max = 100, step = 1, suffix, id: idProp, className, disabled }) {
  const autoId = useId()
  const id = idProp ?? autoId
  const n = Number(value) || 0
  const set = (v) => onChange(Math.max(min, Math.min(max, v)))
  const btn =
    'inline-flex size-9 shrink-0 items-center justify-center text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:pointer-events-none disabled:opacity-40 coarse:size-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action'
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <div className={cn('inline-flex w-fit items-center overflow-hidden rounded-md border bg-surface shadow-xs', error ? 'border-danger' : 'border-line-strong')}>
        <button type="button" className={btn} onClick={() => set(n - step)} disabled={disabled || n <= min} aria-label={`Decrease ${typeof label === 'string' ? label.toLowerCase() : ''}`}>
          <Minus className="size-4" aria-hidden="true" />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={String(n)}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          onChange={(e) => {
            const v = parseInt(e.target.value.replace(/\D/g, ''), 10)
            if (Number.isFinite(v)) set(v)
          }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
            e.preventDefault()
            set(e.key === 'ArrowUp' ? n + step : n - step)
          }}
          className="h-9 w-12 border-x border-line bg-transparent text-center text-sm font-medium tabular-nums text-ink focus:outline-none focus-visible:bg-action-soft coarse:h-11"
        />
        <button type="button" className={btn} onClick={() => set(n + step)} disabled={disabled || n >= max} aria-label={`Increase ${typeof label === 'string' ? label.toLowerCase() : ''}`}>
          <Plus className="size-4" aria-hidden="true" />
        </button>
        {suffix ? <span className="border-l border-line px-3 text-13 text-ink-muted">{suffix}</span> : null}
      </div>
    </Field>
  )
}
