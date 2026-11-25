import { useRef } from 'react'
import { cn } from '@/shared/lib/cn'
import { useIndicator } from '@/shared/lib/useIndicator'

/**
 * A few mutually exclusive views (List | Grid, Week | Month). Radio-group semantics, arrow keys move.
 *   <SegmentedControl aria-label="View" value={view} onValueChange={setView}
 *     options={[{ value: 'list', label: 'List', icon: List }, { value: 'grid', label: 'Grid' }]} />
 */
export function SegmentedControl({ options, value, onValueChange, size = 'md', fullWidth, className, 'aria-label': ariaLabel }) {
  const ref = useRef(null)
  const thumb = useIndicator(ref, '[aria-checked="true"]', `${value}|${options.map((o) => o.value).join(',')}`)

  const move = (e, index) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const step = e.key === 'ArrowRight' ? 1 : -1
    const next = options[(index + step + options.length) % options.length]
    onValueChange(next.value)
    ref.current?.querySelectorAll('button')[(index + step + options.length) % options.length]?.focus()
  }

  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn('relative inline-flex items-center rounded-md bg-surface-hover p-0.5 ring-1 ring-inset ring-line', fullWidth && 'flex w-full', className)}
    >
      {thumb ? (
        <span
          aria-hidden="true"
          className="absolute bottom-0.5 top-0.5 rounded-[6px] bg-surface shadow-xs ring-1 ring-line transition-[left,width] duration-220 ease-out"
          style={{ left: thumb.left, width: thumb.width }}
        />
      ) : null}
      {options.map((o, i) => {
        const on = o.value === value
        const OIcon = o.icon
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onValueChange(o.value)}
            onKeyDown={(e) => move(e, i)}
            className={cn(
              'relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-13 coarse:h-11',
              fullWidth && 'flex-1',
              on ? 'text-ink' : 'text-ink-muted hover:text-ink',
            )}
          >
            {OIcon ? <OIcon className="size-4 shrink-0" aria-hidden="true" /> : null}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
