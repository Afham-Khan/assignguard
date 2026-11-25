import { cn } from '@/shared/lib/cn'

const TONES = {
  neutral: 'bg-surface-hover text-ink-muted ring-line',
  action: 'bg-action-soft text-action ring-action-line',
  success: 'bg-success-soft text-success ring-transparent',
  warning: 'bg-warning-soft text-warning ring-transparent',
  danger: 'bg-danger-soft text-danger ring-transparent',
  info: 'bg-info-soft text-info ring-transparent',
  outline: 'bg-transparent text-ink-muted ring-line-strong',
}

/**
 * A small label: counts, tags, roles, file types.
 *   <Badge>PDF</Badge>  <Badge tone="action">Teacher</Badge>  <Badge tone="danger" mono>AG-7Q2F-KD9M</Badge>
 */
export function Badge({ tone = 'neutral', icon: IconCmp, mono, size = 'md', className, children }) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-md font-medium ring-1 ring-inset',
        size === 'sm' ? 'h-5 px-1.5 text-2xs' : 'h-6 px-2 text-xs',
        mono && 'font-mono tracking-tight',
        TONES[tone],
        className,
      )}
    >
      {IconCmp ? <IconCmp className="size-3.5 shrink-0" aria-hidden="true" /> : null}
      <span className="truncate">{children}</span>
    </span>
  )
}
