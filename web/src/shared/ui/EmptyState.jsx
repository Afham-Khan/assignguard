import { Inbox } from 'lucide-react'
import { cn } from '@/shared/lib/cn'

const TONES = {
  action: 'bg-action-soft text-action ring-action-line',
  neutral: 'bg-surface-hover text-ink-muted ring-line',
  success: 'bg-success-soft text-success ring-transparent',
}

/**
 * Nothing here yet — say why, and offer the next step.
 *   <EmptyState icon={BookOpen} title="No courses yet" description="Join with the code from your teacher."
 *     action={<Button icon={Plus}>Join a course</Button>} />
 * `compact` inside cards/tables; tone action (start here) · neutral (filtered to nothing) · success (all done).
 */
export function EmptyState({ icon: IconCmp = Inbox, title, description, action, secondaryAction, compact, tone = 'action', className }) {
  return (
    <div role="status" className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-10' : 'px-6 py-16', className)}>
      <span aria-hidden="true" className="relative mb-4 inline-flex">
        <span className="absolute -inset-2 rounded-2xl border border-dashed border-line-strong" />
        <span className={cn('relative inline-flex items-center justify-center rounded-xl ring-1 ring-inset', TONES[tone], compact ? 'size-11' : 'size-12')}>
          <IconCmp className={compact ? 'size-5' : 'size-[22px]'} strokeWidth={1.8} />
        </span>
      </span>
      <h3 className={cn('mt-2 font-display font-semibold text-ink', compact ? 'text-base' : 'text-lg')}>{title}</h3>
      {description ? <p className={cn('mt-1 max-w-sm text-ink-muted', compact ? 'text-13' : 'text-sm')}>{description}</p> : null}
      {action || secondaryAction ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {secondaryAction}
          {action}
        </div>
      ) : null}
    </div>
  )
}
