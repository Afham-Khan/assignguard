import * as SwitchPrimitive from '@radix-ui/react-switch'
import { forwardRef, useId } from 'react'
import { cn } from '@/shared/lib/cn'

/**
 *   <Switch label="Check similarity" description="Compare submissions inside this course." checked={on} onCheckedChange={setOn} />
 * The label sits at the start, the switch at the end (settings rows).
 */
export const Switch = forwardRef(function Switch({ label, description, id, className, disabled, ...rest }, ref) {
  const autoId = useId()
  const switchId = id ?? autoId
  const control = (
    <SwitchPrimitive.Root
      ref={ref}
      id={switchId}
      disabled={disabled}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-line-strong touch-target transition-colors duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        'data-[state=checked]:bg-action disabled:cursor-not-allowed disabled:opacity-50',
        !label && className,
      )}
      {...rest}
    >
      <SwitchPrimitive.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow-xs transition-transform duration-150 ease-out data-[state=checked]:translate-x-[18px]" />
    </SwitchPrimitive.Root>
  )
  if (!label) return control
  return (
    <div className={cn('flex items-start justify-between gap-4', disabled && 'opacity-60', className)}>
      <label htmlFor={switchId} className="min-w-0 cursor-pointer select-none">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description ? <span className="mt-0.5 block text-13 text-ink-muted">{description}</span> : null}
      </label>
      <span className="flex h-5 items-center">{control}</span>
    </div>
  )
})
