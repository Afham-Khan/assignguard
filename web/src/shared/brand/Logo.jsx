import { useId } from 'react'
import { cn } from '@/shared/lib/cn'

/**
 * The AssignGuard mark: a shield silhouette cut from a document page — folded top corner, check stroke knocked out.
 * One colour (currentColor); the check is transparent, so it works on any surface, including the dark sidebar.
 *   <LogoMark className="size-6 text-action" />
 *   <Logo />                 mark + "AssignGuard" wordmark (Manrope)
 */
export function LogoMark({ className, title }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 24 24" className={cn('shrink-0', className)} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <mask id={`ag-m-${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <rect width="24" height="24" fill="#fff" />
        <path d="m8.4 12.4 2.6 2.6 4.8-4.8" fill="none" stroke="#000" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </mask>
      <g fill="currentColor" mask={`url(#ag-m-${id})`}>
        <path d="M4.5 3H14v5h5.5v4.2c0 4.3-2.9 7.5-7.5 9.3-4.6-1.8-7.5-5-7.5-9.3V3Z" />
      </g>
      <path d="M15.5 3 19.5 7h-4V3Z" fill="currentColor" />
    </svg>
  )
}

/** Mark + wordmark. `tone="sidebar"` for the dark rail; `compact` hides the wordmark. */
export function Logo({ className, tone = 'default', compact = false, size = 'md' }) {
  const mark = size === 'lg' ? 'size-8' : size === 'sm' ? 'size-5' : 'size-7'
  const text = size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-sm' : 'text-[17px]'
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className={cn(mark, tone === 'sidebar' ? 'text-sidebar-ink' : 'text-action')} title={compact ? 'AssignGuard' : undefined} />
      {compact ? null : (
        <span className={cn('font-display font-bold tracking-[-0.02em]', text, tone === 'sidebar' ? 'text-sidebar-ink' : 'text-ink')}>
          Assign<span className={tone === 'sidebar' ? 'text-sidebar-muted' : 'text-ink-muted'}>Guard</span>
        </span>
      )}
    </span>
  )
}
