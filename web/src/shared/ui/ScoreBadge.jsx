import { formatPercent } from '@/core/format'
import { cn } from '@/shared/lib/cn'

/**
 * Similarity bands (ARCHITECTURE §8): < 25 low (success) · 25 – threshold watch (warning) · ≥ threshold high (danger).
 *   similarityBand(52, 40) → { key: 'high', label: 'High', tone: 'danger' }
 */
export const similarityBand = (score, threshold = 40) => {
  const s = score === null || score === undefined || score === '' ? NaN : Number(score)
  if (!Number.isFinite(s)) return { key: 'none', label: 'Not checked', tone: 'neutral' }
  if (s >= threshold) return { key: 'high', label: 'High', tone: 'danger' }
  if (s >= 25) return { key: 'watch', label: 'Watch', tone: 'warning' }
  return { key: 'low', label: 'Low', tone: 'success' }
}

const TONE = {
  success: { pill: 'bg-success-soft text-success', stroke: 'stroke-success', text: 'text-success' },
  warning: { pill: 'bg-warning-soft text-warning', stroke: 'stroke-warning', text: 'text-warning' },
  danger: { pill: 'bg-danger-soft text-danger', stroke: 'stroke-danger', text: 'text-danger' },
  neutral: { pill: 'bg-surface-hover text-ink-muted', stroke: 'stroke-line-strong', text: 'text-ink-muted' },
}

/**   <ScoreBadge score={52.4} threshold={40} />   "52.4%" in the band's colour; `showBand` adds "· High". */
export function ScoreBadge({ score, threshold = 40, showBand, size = 'md', className }) {
  const band = similarityBand(score, threshold)
  const t = TONE[band.tone]
  return (
    <span
      className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md font-semibold tabular-nums', size === 'sm' ? 'h-5 px-1.5 text-2xs' : 'h-6 px-2 text-xs', t.pill, className)}
      title={`${band.label} similarity`}
    >
      {band.key === 'none' ? '—' : formatPercent(score)}
      {showBand && band.key !== 'none' ? <span className="font-medium opacity-80">· {band.label}</span> : null}
    </span>
  )
}

/**
 * A ring for one headline score (submission detail, compare view).
 *   <ScoreRing score={47.2} threshold={40} size={72} label="Similarity" />
 */
export function ScoreRing({ score, threshold = 40, size = 64, stroke = 6, label, className }) {
  const band = similarityBand(score, threshold)
  const t = TONE[band.tone]
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Number.isFinite(Number(score)) ? Math.max(0, Math.min(100, Number(score))) : 0
  return (
    <div className={cn('inline-flex items-center gap-3', className)}>
      <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" className="stroke-surface-hover" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            className={cn(t.stroke, 'transition-[stroke-dashoffset] duration-700 ease-out')}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c - (pct / 100) * c}
          />
        </svg>
        <span className={cn('absolute inset-0 flex items-center justify-center font-display font-semibold tabular-nums', size >= 64 ? 'text-base' : 'text-xs', t.text)}>
          {band.key === 'none' ? '—' : `${Number(pct.toFixed(1))}%`}
        </span>
      </span>
      {label ? (
        <span className="min-w-0">
          <span className="block text-13 text-ink-muted">{label}</span>
          <span className={cn('block text-sm font-semibold', t.text)}>{band.label}</span>
        </span>
      ) : null}
      <span className="sr-only">
        {label ?? 'Similarity'} {formatPercent(score)}, {band.label}
      </span>
    </div>
  )
}
