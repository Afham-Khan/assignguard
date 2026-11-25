import { cn } from '@/shared/lib/cn'

const TONES = {
  action: 'bg-action-soft text-action ring-action-line',
  success: 'bg-success-soft text-success ring-transparent',
  warning: 'bg-warning-soft text-warning ring-transparent',
  danger: 'bg-danger-soft text-danger ring-transparent',
  info: 'bg-info-soft text-info ring-transparent',
  neutral: 'bg-surface-hover text-ink-muted ring-line',
  solid: 'bg-action text-on-action ring-transparent',
}

const SIZES = {
  xs: 'size-6 rounded-md [&>svg]:size-3.5',
  sm: 'size-8 rounded-lg [&>svg]:size-4',
  md: 'size-10 rounded-lg [&>svg]:size-5',
  lg: 'size-11 rounded-xl [&>svg]:size-[22px]',
}

/**
 * An icon on a tinted tile — the one way to show a module or meaning icon (page headers, stat cards, dialogs).
 * Tone carries meaning: action (module / neutral-positive) · success · warning · danger · info · neutral · solid.
 *   <IconTile icon={BookOpen} />   <IconTile icon={ShieldAlert} tone="danger" size="sm" />
 */
export function IconTile({ icon: IconCmp, tone = 'action', size = 'md', className }) {
  if (!IconCmp) return null
  return (
    <span aria-hidden="true" className={cn('inline-flex shrink-0 items-center justify-center ring-1 ring-inset', TONES[tone] ?? TONES.action, SIZES[size], className)}>
      <IconCmp strokeWidth={1.9} />
    </span>
  )
}
