import { isToday } from 'date-fns'
import { BellOff, CheckCheck } from 'lucide-react'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useMe } from '@/core/auth'
import { toDate } from '@/core/format'
import { errorMessage } from '@/core/query'
import { PageContainer } from '@/shared/layout/PageContainer'
import { cn } from '@/shared/lib/cn'
import { Reveal, staggerStyle } from '@/shared/motion'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { EmptyState } from '@/shared/ui/EmptyState'
import { ErrorState } from '@/shared/ui/ErrorState'
import { PageHeader } from '@/shared/ui/PageHeader'
import { Pagination } from '@/shared/ui/Pagination'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { NotificationItem, NotificationSkeleton } from './components/NotificationItem'
import { useMarkNotificationsRead, useNotifications } from './hooks/useNotifications'
import { useOpenNotification } from './hooks/useOpenNotification'

const PER_PAGE = 25

const groupByDay = (items) => {
  const today = []
  const earlier = []
  items.forEach((n) => (isToday(toDate(n.created_at) ?? 0) ? today : earlier).push(n))
  return [
    { key: 'today', label: 'Today', items: today, offset: 0 },
    { key: 'earlier', label: 'Earlier', items: earlier, offset: today.length },
  ].filter((g) => g.items.length)
}

export default function NotificationsPage() {
  const [sp, setSp] = useSearchParams()
  const filter = sp.get('filter') === 'unread' ? 'unread' : 'all'
  const page = Math.max(1, Number(sp.get('page')) || 1)
  const { user } = useMe()
  const unreadCount = user?.unread_notifications ?? 0

  const q = useNotifications({ page, perPage: PER_PAGE, unread: filter === 'unread' })
  const markAll = useMarkNotificationsRead()
  const open = useOpenNotification()

  const items = useMemo(() => q.data?.data ?? [], [q.data])
  const groups = useMemo(() => groupByDay(items), [items])
  const total = q.data?.meta?.total ?? 0

  const setParams = (changes) =>
    setSp(
      (prev) => {
        const next = new URLSearchParams(prev)
        Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, String(v)) : next.delete(k)))
        return next
      },
      { replace: true },
    )

  const onMarkAll = () =>
    markAll.mutate(
      { all: true },
      {
        onSuccess: (res) => toast.success('All caught up', { description: res?.marked ? `${res.marked} marked as read.` : undefined }),
        onError: (err) => toast.error("Couldn't mark notifications as read", { description: err.message }),
      },
    )

  return (
    <PageContainer width="md">
      <PageHeader
        title="Notifications"
        subtitle="Deadlines, grades, announcements and integrity alerts."
        actions={
          !unreadCount && filter === 'all' && q.isSuccess && !total ? null : (
            <Button variant="secondary" icon={CheckCheck} onClick={onMarkAll} loading={markAll.isPending} disabled={!unreadCount}>
              Mark all as read
            </Button>
          )
        }
      />

      <Reveal delay={0.04}>
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <SegmentedControl
              aria-label="Show"
              value={filter}
              onValueChange={(v) => setParams({ filter: v === 'unread' ? 'unread' : '', page: '' })}
              options={[
                { value: 'all', label: 'All' },
                { value: 'unread', label: unreadCount ? `Unread (${unreadCount > 99 ? '99+' : unreadCount})` : 'Unread' },
              ]}
            />
            {q.isSuccess && total ? <p className="text-13 tabular-nums text-ink-subtle">{total} total</p> : null}
          </div>

          {q.isPending ? (
            <NotificationSkeleton rows={6} />
          ) : q.isError && !q.data ? (
            <ErrorState title="Couldn't load notifications" description={errorMessage(q.error)} onRetry={() => q.refetch()} retrying={q.isFetching} />
          ) : !items.length ? (
            filter === 'unread' ? (
              <EmptyState
                tone="success"
                icon={CheckCheck}
                title="You're all caught up"
                description="No unread notifications."
                action={
                  <Button variant="secondary" onClick={() => setParams({ filter: '', page: '' })}>
                    Show all
                  </Button>
                }
              />
            ) : (
              <EmptyState tone="neutral" icon={BellOff} title="No notifications yet" description="New assignments, deadlines, grades and alerts will show up here." />
            )
          ) : (
            <div className={cn('transition-opacity duration-150', q.isPlaceholderData && 'opacity-60')} aria-busy={q.isFetching || undefined}>
              {q.isError ? <ErrorState inline description={errorMessage(q.error)} onRetry={() => q.refetch()} retrying={q.isFetching} /> : null}
              {groups.map((g) => (
                <section key={g.key} aria-labelledby={`notif-${g.key}`}>
                  <h2 id={`notif-${g.key}`} className="border-b border-line bg-surface-sunk px-4 py-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink-subtle sm:px-5">
                    {g.label}
                  </h2>
                  <ul className="divide-y divide-line">
                    {g.items.map((n, i) => (
                      <li key={n.id} className="animate-rise-in" style={staggerStyle(g.offset + i)}>
                        <NotificationItem notification={n} onOpen={open} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {q.data && total > PER_PAGE ? <Pagination page={page} pageSize={PER_PAGE} total={total} onPageChange={(p) => setParams({ page: p > 1 ? p : '' })} /> : null}
        </Card>
      </Reveal>
    </PageContainer>
  )
}
