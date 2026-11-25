import { initials } from '@/core/format'
import { cn } from '@/shared/lib/cn'

const SIZES = { xs: 'size-6 text-2xs', sm: 'size-8 text-xs', md: 'size-9 text-13', lg: 'size-12 text-base' }
// Tints picked by name, so a person keeps the same colour everywhere. Token pairs only.
const TINTS = [
  'bg-action-soft text-action',
  'bg-info-soft text-info',
  'bg-success-soft text-success',
  'bg-warning-soft text-warning',
  'bg-danger-soft text-danger',
  'bg-surface-hover text-ink-muted',
]

const tintFor = (name = '') => {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return TINTS[h % TINTS.length]
}

/**   <Avatar name="Ayesha Khan" size="sm" />   initials on a tint derived from the name. */
export function Avatar({ name, size = 'md', className, tone }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-semibold',
        SIZES[size],
        tone === 'sidebar' ? 'bg-sidebar-active text-sidebar-ink' : tintFor(name),
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}
