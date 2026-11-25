import { ArrowRight, Bell, BellOff } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '@/core/query'
import { Button } from '@/shared/ui/Button'
import { EmptyState } from '@/shared/ui/EmptyState'
import { ErrorState } from '@/shared/ui/ErrorState'
import { IconButton } from '@/shared/ui/IconButton'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/Popover'
import { useLatestNotifications, useMarkNotificationsRead } from '../hooks/useNotifications'
import { useOpenNotification } from '../hooks/useOpenNotification'
import { NotificationItem, NotificationSkeleton } from './NotificationItem'

/** Topbar bell: unread count on the icon; opening it loads the latest 6 (cached 30s, no polling). */
export function NotificationsPopover({ unread = 0, preview }) {
  const [open, setOpen] = useState(false)
  const q = useLatestNotifications({ enabled: open && !preview })
  const markAll = useMarkNotificationsRead()
  const close = () => setOpen(false)
  const openItem = useOpenNotification({ onNavigate: close })
  const items = q.data?.data ?? []

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <IconButton
          icon={Bell}
          label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
          badge={unread ? (unread > 99 ? '99+' : unread) : undefined}
          tooltip={!open}
        />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex w-[380px] flex-col overflow-hidden p-0"
        aria-label="Latest notifications"
        onOpenAutoFocus={(e) => {
          // Land on the panel itself, not on "Mark all as read" (Enter must never mark everything by accident).
          e.preventDefault()
          e.currentTarget.focus()
        }}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2.5 pl-4">
          <h2 className="font-display text-sm font-semibold text-ink">Notifications</h2>
          {unread ? (
            <Button
              variant="ghost"
              size="sm"
              loading={markAll.isPending}
              onClick={() => markAll.mutate({ all: true }, { onError: (err) => toast.error("Couldn't mark notifications as read", { description: err.message }) })}
            >
              Mark all as read
            </Button>
          ) : (
            <span className="py-1.5 text-13 text-ink-subtle">All read</span>
          )}
        </div>
        <div className="max-h-[min(440px,calc(var(--radix-popover-content-available-height)-100px))] overflow-y-auto overscroll-contain">
          {preview ? (
            <EmptyState compact tone="neutral" icon={Bell} title="Preview" description="Notifications load for signed-in users." />
          ) : q.isPending ? (
            <NotificationSkeleton rows={4} compact />
          ) : q.isError ? (
            <ErrorState compact title="Couldn't load notifications" description={errorMessage(q.error)} onRetry={() => q.refetch()} retrying={q.isFetching} />
          ) : items.length ? (
            <ul className="divide-y divide-line">
              {items.map((n) => (
                <li key={n.id}>
                  <NotificationItem notification={n} onOpen={openItem} compact />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact tone="neutral" icon={BellOff} title="No notifications yet" description="Deadlines, grades and alerts will show up here." />
          )}
        </div>
        <Link
          to="/notifications"
          onClick={close}
          className="flex h-11 items-center justify-center gap-1.5 border-t border-line text-13 font-semibold text-action transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action"
        >
          View all notifications <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </PopoverContent>
    </Popover>
  )
}
