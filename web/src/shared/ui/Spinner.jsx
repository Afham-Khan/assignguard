import { cn } from '@/shared/lib/cn'

const SIZES = { xs: 'size-3', sm: 'size-4', md: 'size-5', lg: 'size-8' }

/**   <Spinner size="sm" />   — inherits currentColor; announces "Loading" unless `label={false}`. */
export function Spinner({ size = 'md', className, label = 'Loading' }) {
  return (
    <span role={label ? 'status' : undefined} className={cn('inline-flex', className)}>
      <svg viewBox="0 0 24 24" fill="none" className={cn('animate-spin', SIZES[size])} aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  )
}
