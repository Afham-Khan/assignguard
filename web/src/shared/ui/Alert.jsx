import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react'
import { cn } from '@/shared/lib/cn'

const TONES = {
  info: { box: 'bg-info-soft text-info', icon: Info },
  success: { box: 'bg-success-soft text-success', icon: CheckCircle2 },
  warning: { box: 'bg-warning-soft text-warning', icon: TriangleAlert },
  danger: { box: 'bg-danger-soft text-danger', icon: AlertCircle },
  neutral: { box: 'bg-surface-hover text-ink-muted', icon: Info },
}

/**
 * An inline message inside a form or card (not a toast).
 *   <Alert tone="danger" title="Couldn't sign you in">Check your email and password.</Alert>
 */
export function Alert({ tone = 'info', title, children, icon, action, className }) {
  const t = TONES[tone] ?? TONES.info
  const Icon = icon ?? t.icon
  return (
    <div role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-lg px-3.5 py-3 text-sm', t.box, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn('text-ink-muted', title && 'mt-0.5')}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
