import { cn } from '@/shared/lib/cn'

const TONES = {
  neutral: { pill: 'bg-surface-hover text-ink-muted', dot: 'bg-ink-subtle' },
  action: { pill: 'bg-action-soft text-action', dot: 'bg-action' },
  success: { pill: 'bg-success-soft text-success', dot: 'bg-success' },
  warning: { pill: 'bg-warning-soft text-warning', dot: 'bg-warning' },
  danger: { pill: 'bg-danger-soft text-danger', dot: 'bg-danger' },
  info: { pill: 'bg-info-soft text-info', dot: 'bg-info' },
}

/**
 * Every domain status in one map: value → { label, tone }. Feature code passes the raw API value.
 * Unknown values fall back to a neutral pill with a humanised label.
 */
export const STATUS = {
  // assignments
  draft: { label: 'Draft', tone: 'neutral' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  published: { label: 'Published', tone: 'success' },
  closed: { label: 'Closed', tone: 'neutral' },
  // submissions
  not_submitted: { label: 'Not submitted', tone: 'neutral' },
  submitted: { label: 'Submitted', tone: 'info' },
  late: { label: 'Late', tone: 'warning' },
  graded: { label: 'Graded', tone: 'action' },
  returned: { label: 'Returned', tone: 'success' },
  released: { label: 'Released', tone: 'success' },
  // similarity processing
  pending: { label: 'Pending', tone: 'neutral' },
  processing: { label: 'Checking', tone: 'info' },
  done: { label: 'Checked', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  skipped: { label: 'Skipped', tone: 'neutral' },
  // match review
  dismissed: { label: 'Dismissed', tone: 'neutral' },
  confirmed: { label: 'Confirmed', tone: 'danger' },
  flagged: { label: 'Flagged', tone: 'danger' },
  // documents
  ready: { label: 'Ready', tone: 'success' },
  empty: { label: 'Too short', tone: 'warning' },
  // users / courses
  active: { label: 'Active', tone: 'success' },
  inactive: { label: 'Deactivated', tone: 'neutral' },
  archived: { label: 'Archived', tone: 'neutral' },
}

const humanise = (v) => String(v ?? '').replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

/**
 *   <StatusPill status="published" />            label + tone from STATUS
 *   <StatusPill tone="warning">Due in 5 h</StatusPill>
 */
export function StatusPill({ status, tone, children, dot = true, size = 'md', className }) {
  const known = status ? STATUS[status] : null
  const t = TONES[tone ?? known?.tone ?? 'neutral'] ?? TONES.neutral
  return (
    <span
      className={cn(
        'inline-flex max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full font-medium',
        size === 'sm' ? 'h-5 px-2 text-2xs' : 'h-6 px-2.5 text-xs',
        t.pill,
        className,
      )}
    >
      {dot ? <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', t.dot)} /> : null}
      <span className="truncate">{children ?? known?.label ?? humanise(status)}</span>
    </span>
  )
}
