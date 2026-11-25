import { Slot, Slottable } from '@radix-ui/react-slot'
import { forwardRef } from 'react'
import { cn } from '@/shared/lib/cn'
import { Spinner } from './Spinner'

const VARIANTS = {
  primary: 'bg-action text-on-action shadow-xs hover:bg-action-hover',
  secondary: 'border border-line-strong bg-surface text-ink shadow-xs hover:border-ink-subtle hover:bg-surface-hover',
  soft: 'bg-action-soft text-action hover:bg-action-line',
  ghost: 'text-ink-muted hover:bg-surface-hover hover:text-ink',
  danger: 'bg-danger text-white shadow-xs hover:opacity-90',
  'danger-soft': 'bg-danger-soft text-danger hover:bg-danger hover:text-white',
  link: 'h-auto px-0 text-action underline-offset-4 hover:underline',
}

/** sm 32px · md 36px · lg 44px. Touch screens never go under 44px. */
export const CONTROL_HEIGHT = {
  sm: 'h-8 coarse:h-11',
  md: 'h-9 coarse:h-11',
  lg: 'h-11',
}

const PADDING = {
  sm: 'gap-1.5 px-3 text-13',
  md: 'gap-2 px-3.5 text-sm',
  lg: 'gap-2 px-5 text-[15px]',
}

export const buttonClass = ({ variant = 'primary', size = 'md', fullWidth, className } = {}) =>
  cn(
    'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-md font-display font-semibold tracking-[-0.005em]',
    'transition-[background-color,border-color,color,box-shadow,opacity] duration-150 disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
    VARIANTS[variant],
    variant === 'link' ? 'gap-1.5 text-sm' : cn(CONTROL_HEIGHT[size], PADDING[size]),
    fullWidth && 'w-full',
    className,
  )

/**
 *   <Button icon={Plus} onClick={…}>New course</Button>
 *   <Button variant="secondary" loading={saving}>Save</Button>
 *   <Button asChild variant="ghost"><Link to="/courses">All courses</Link></Button>
 * Variants: primary (one per area) · secondary · soft · ghost · danger · danger-soft · link.
 */
export const Button = forwardRef(function Button(
  { variant, size = 'md', icon: IconStart, iconEnd: IconEnd, loading, fullWidth, asChild, className, children, disabled, type, ...rest },
  ref,
) {
  const Comp = asChild ? Slot : 'button'
  const iconSize = size === 'sm' ? 'size-4' : 'size-[17px]'
  return (
    <Comp
      ref={ref}
      type={asChild ? undefined : (type ?? 'button')}
      className={buttonClass({ variant, size, fullWidth, className })}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size="sm" label={false} /> : IconStart ? <IconStart className={cn(iconSize, 'shrink-0')} aria-hidden="true" /> : null}
      <Slottable>{children}</Slottable>
      {IconEnd && !loading ? <IconEnd className={cn(iconSize, 'shrink-0')} aria-hidden="true" /> : null}
    </Comp>
  )
})
