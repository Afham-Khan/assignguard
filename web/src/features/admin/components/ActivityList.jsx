import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import { formatDateTime, formatRelative } from '@/core/format'
import { useNow } from '@/shared/lib/useNow'
import { cn } from '@/shared/lib/cn'
import { Avatar, Skeleton, staggerStyle } from '@/shared/ui'
import { actionTone, describeEvent, subjectLabel, subjectLink } from '../auditActions'

const DOT = { danger: 'bg-danger', warning: 'bg-warning', neutral: 'bg-line-strong' }

/** Recent audit events as sentences: who did what, to which record, how long ago. */
export function ActivityList({ events, loading, rows = 6 }) {
  const now = useNow(60_000)
  if (loading) {
    return (
      <ul className="divide-y divide-line">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="flex items-center gap-3 px-5 py-3">
            <Skeleton className="size-8" rounded="full" />
            <div className="flex-1">
              <Skeleton className="h-3.5 w-3/5" />
              <Skeleton className="mt-2 h-3 w-1/4" />
            </div>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className="divide-y divide-line">
      {events.map((e, i) => {
        const to = subjectLink(e.subject_type, e.subject_id)
        const self = e.subject_type === 'User' && e.actor && e.subject_id === e.actor.id
        const tone = actionTone(e.action)
        return (
          <li key={e.id} className="flex animate-rise-in items-start gap-3 px-5 py-3" style={staggerStyle(i)}>
            <span className="relative mt-0.5 shrink-0">
              <Avatar name={e.actor?.name ?? '?'} size="sm" />
              {tone !== 'neutral' ? <span aria-hidden="true" className={cn('absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-surface', DOT[tone])} /> : null}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-ink">{describeEvent(e)}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-subtle">
                <time dateTime={e.created_at} title={formatDateTime(e.created_at)}>
                  {formatRelative(e.created_at, now)}
                </time>
                {e.subject_type && !self ? (
                  <>
                    <span aria-hidden="true">·</span>
                    {to ? (
                      <Link to={to} className="inline-flex items-center gap-0.5 rounded font-medium text-ink-muted hover:text-action coarse:-my-3.5 coarse:py-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">
                        {subjectLabel(e.subject_type)} #{e.subject_id}
                        <ArrowUpRight className="size-3" aria-hidden="true" />
                      </Link>
                    ) : (
                      <span>
                        {subjectLabel(e.subject_type)}
                        {e.subject_id ? ` #${e.subject_id}` : ''}
                      </span>
                    )}
                  </>
                ) : null}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
