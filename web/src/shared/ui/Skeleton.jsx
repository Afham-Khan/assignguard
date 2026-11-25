import { cn } from '@/shared/lib/cn'

/**   <Skeleton className="h-4 w-32" />   shimmer block; size it like the content it stands for. */
export function Skeleton({ className, rounded = 'md' }) {
  return <span aria-hidden="true" className={cn('skeleton block', rounded === 'full' ? 'rounded-full' : 'rounded-md', className)} />
}

/** Lines of text; the last one shorter. */
export function SkeletonText({ lines = 3, className }) {
  return (
    <div className={cn('flex flex-col gap-2', className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn('h-3.5', i === lines - 1 ? 'w-3/5' : i % 2 ? 'w-11/12' : 'w-full')} />
      ))}
    </div>
  )
}

/** A card placeholder: optional icon tile + title + text lines. */
export function SkeletonCard({ lines = 2, icon = true, className }) {
  return (
    <div className={cn('rounded-xl border border-line bg-surface p-5 shadow-card', className)} role="status" aria-label="Loading">
      <div className="flex items-center gap-3">
        {icon ? <Skeleton className="size-10 rounded-lg" /> : null}
        <div className="flex-1">
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="mt-2 h-3 w-1/4" />
        </div>
      </div>
      <SkeletonText lines={lines} className="mt-5" />
    </div>
  )
}
