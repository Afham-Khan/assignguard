import { forwardRef } from 'react'
import { cn } from '@/shared/lib/cn'
import { Tooltip } from './Tooltip'

const VARIANTS = {
  ghost: 'text-ink-muted hover:bg-surface-hover hover:text-ink data-[state=open]:bg-surface-hover data-[state=open]:text-ink',
  secondary: 'border border-line-strong bg-surface text-ink-muted shadow-xs hover:bg-surface-hover hover:text-ink data-[state=open]:bg-surface-hover',
  soft: 'bg-action-soft text-action hover:bg-action-line',
  sidebar: 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-ink',
}

const SIZES = {
  xs: 'size-7 coarse:size-10 touch-target [&>svg]:size-4',
  sm: 'size-8 coarse:size-11 [&>svg]:size-4',
  md: 'size-9 coarse:size-11 [&>svg]:size-[18px]',
  lg: 'size-11 [&>svg]:size-5',
}

/**
 *   <IconButton icon={Bell} label="Notifications" badge={3} onClick={…} />
 * `label` is required (aria-label + tooltip). `badge` = small count on the corner; `dot` = something changed.
 */
export const IconButton = forwardRef(function IconButton(
  { icon: IconCmp, label, variant = 'ghost', size = 'md', tooltip = true, tooltipSide, badge, dot, active, className, type, ...rest },
  ref,
) {
  const button = (
    <button
      ref={ref}
      type={type ?? 'button'}
      aria-label={label}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-md transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
        VARIANTS[variant],
        SIZES[size],
        active && 'bg-action-soft text-action hover:bg-action-soft hover:text-action',
        className,
      )}
      {...rest}
    >
      <IconCmp aria-hidden="true" />
      {badge ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-0.5 -top-0.5 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-surface"
        >
          {badge}
        </span>
      ) : dot ? (
        <span aria-hidden="true" className="pointer-events-none absolute right-1.5 top-1.5 size-1.5 rounded-full bg-action ring-2 ring-surface" />
      ) : null}
    </button>
  )
  return tooltip ? (
    <Tooltip content={label} side={tooltipSide}>
      {button}
    </Tooltip>
  ) : (
    button
  )
})
