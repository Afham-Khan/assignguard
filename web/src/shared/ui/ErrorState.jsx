import { AlertCircle, CloudOff, RefreshCw } from 'lucide-react'
import { cn } from '@/shared/lib/cn'
import { Button } from './Button'

/**
 * Something failed to load. Always offer a retry when there is one.
 *   <ErrorState description={errorMessage(error)} onRetry={refetch} retrying={isFetching} />
 *   <ErrorState inline … />   a one-line banner above content that did load
 */
export function ErrorState({ title = "Couldn't load this", description, onRetry, retrying, compact, inline, offline, className }) {
  if (inline) {
    return (
      <div role="alert" className={cn('flex flex-wrap items-center gap-3 border-b border-line bg-danger-soft px-4 py-2.5 text-13 text-danger sm:px-5', className)}>
        <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">{description ?? title}</span>
        {onRetry ? (
          <button type="button" onClick={onRetry} disabled={retrying} className="inline-flex items-center gap-1.5 font-semibold hover:underline disabled:opacity-60">
            <RefreshCw className={cn('size-3.5', retrying && 'animate-spin')} aria-hidden="true" /> Try again
          </button>
        ) : null}
      </div>
    )
  }
  const Icon = offline ? CloudOff : AlertCircle
  return (
    <div role="alert" className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-10' : 'px-6 py-16', className)}>
      <span className="mb-4 inline-flex size-12 items-center justify-center rounded-xl bg-danger-soft text-danger">
        <Icon className="size-[22px]" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <h3 className="font-display text-base font-semibold text-ink">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p> : null}
      {onRetry ? (
        <Button variant="secondary" size="sm" icon={RefreshCw} loading={retrying} onClick={onRetry} className="mt-5">
          Try again
        </Button>
      ) : null}
    </div>
  )
}
