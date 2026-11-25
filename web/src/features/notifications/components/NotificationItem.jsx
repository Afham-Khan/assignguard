import { formatDateTime, formatRelative } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { IconTile } from '@/shared/ui/IconTile'
import { Skeleton } from '@/shared/ui/Skeleton'
import { describeNotification } from '../notificationTypes'

/**
 * One notification as a full-width button: icon, title, body, time; unread = bold title + dot.
 * `onOpen(notification, link)` marks it read and follows the link (the parent decides how).
 */
export function NotificationItem({ notification, onOpen, compact, className, style }) {
  const { icon, tone, title, body, link } = describeNotification(notification)
  const unread = !notification.read_at
  return (
    <button
      type="button"
      onClick={() => onOpen(notification, link)}
      style={style}
      className={cn(
        'group relative flex w-full items-start gap-3 text-left transition-colors duration-150 hover:bg-surface-hover',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action',
        compact ? 'px-3 py-3' : 'px-4 py-4 sm:px-5',
        className,
      )}
    >
      <IconTile icon={icon} tone={unread ? tone : 'neutral'} size={compact ? 'sm' : 'md'} />
      <span className="min-w-0 flex-1">
        <span className={cn('block text-sm', unread ? 'font-semibold text-ink' : 'font-medium text-ink-muted', compact && 'line-clamp-2')}>{title}</span>
        {body ? <span className={cn('mt-0.5 block text-13 text-ink-muted', compact ? 'truncate' : 'line-clamp-2')}>{body}</span> : null}
        <time dateTime={notification.created_at} title={formatDateTime(notification.created_at)} className="mt-1 block text-xs text-ink-subtle">
          {formatRelative(notification.created_at)}
        </time>
      </span>
      {unread ? (
        <span className="mt-1.5 inline-flex size-2 shrink-0 rounded-full bg-action">
          <span className="sr-only">Unread</span>
        </span>
      ) : (
        <span aria-hidden="true" className="size-2 shrink-0" />
      )}
    </button>
  )
}

export function NotificationSkeleton({ rows = 5, compact }) {
  return (
    <ul role="status" aria-label="Loading notifications" className="divide-y divide-line">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className={cn('flex items-start gap-3', compact ? 'px-3 py-3' : 'px-4 py-4 sm:px-5')}>
          <Skeleton className={cn('rounded-lg', compact ? 'size-8' : 'size-10')} />
          <div className="flex-1">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="mt-2 h-3 w-2/5" />
            <Skeleton className="mt-2 h-2.5 w-16" />
          </div>
        </li>
      ))}
    </ul>
  )
}
