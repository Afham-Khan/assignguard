import { cn } from '@/shared/lib/cn'

const TONES = { action: 'bg-action', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', info: 'bg-info' }

/**
 *   <ProgressBar value={64} label="Graded" showValue />          determinate
 *   <ProgressBar label="Uploading" />                            indeterminate (value undefined)
 *   <ProgressBar value={18} max={24} label="Submitted" valueText="18 of 24" tone="success" />
 */
export function ProgressBar({ value, max = 100, label, showValue, valueText, tone = 'action', size = 'md', className }) {
  const known = typeof value === 'number' && Number.isFinite(value)
  const pct = known ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  return (
    <div className={cn('min-w-0', className)}>
      {label || showValue || valueText ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-13">
          {label ? <span className="truncate text-ink-muted">{label}</span> : <span />}
          {showValue || valueText ? <span className="font-medium tabular-nums text-ink">{valueText ?? `${Math.round(pct)}%`}</span> : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-label={typeof label === 'string' ? label : undefined}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={known ? value : undefined}
        aria-valuetext={valueText}
        className={cn('relative overflow-hidden rounded-full bg-surface-hover', size === 'sm' ? 'h-1' : 'h-1.5')}
      >
        {known ? (
          <span className={cn('block h-full rounded-full transition-[width] duration-220 ease-out', TONES[tone])} style={{ width: `${pct}%` }} />
        ) : (
          <span className={cn('absolute inset-y-0 left-0 w-1/3 animate-indeterminate rounded-full', TONES[tone])} />
        )}
      </div>
    </div>
  )
}
