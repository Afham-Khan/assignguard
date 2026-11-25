import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import { Check, Minus } from 'lucide-react'
import { forwardRef, useId } from 'react'
import { cn } from '@/shared/lib/cn'

/**
 *   <Checkbox label="Remember me" checked={v} onCheckedChange={setV} />
 *   <Checkbox aria-label="Select row" checked="indeterminate" … />
 * With react-hook-form use a Controller (checked / onCheckedChange).
 */
export const Checkbox = forwardRef(function Checkbox({ label, description, id, className, disabled, ...rest }, ref) {
  const autoId = useId()
  const boxId = id ?? autoId
  const box = (
    <CheckboxPrimitive.Root
      ref={ref}
      id={boxId}
      disabled={disabled}
      className={cn(
        'peer inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-line-strong bg-surface shadow-xs transition-colors duration-120',
        'hover:border-ink-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        'data-[state=checked]:border-action data-[state=checked]:bg-action data-[state=checked]:text-on-action',
        'data-[state=indeterminate]:border-action data-[state=indeterminate]:bg-action data-[state=indeterminate]:text-on-action',
        'disabled:cursor-not-allowed disabled:opacity-50',
        // invisible 44px hit area on touch
        'relative coarse:before:absolute coarse:before:-inset-3.5 coarse:before:content-[""]',
        !label && className,
      )}
      {...rest}
    >
      <CheckboxPrimitive.Indicator className="inline-flex">
        {rest.checked === 'indeterminate' ? <Minus className="size-3" strokeWidth={3} /> : <Check className="size-3" strokeWidth={3} />}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
  if (!label) return box
  return (
    <div className={cn('flex items-start gap-2.5', disabled && 'opacity-60', className)}>
      <span className="flex h-5 items-center">{box}</span>
      <label htmlFor={boxId} className="min-w-0 cursor-pointer select-none text-sm text-ink">
        {label}
        {description ? <span className="mt-0.5 block text-13 text-ink-muted">{description}</span> : null}
      </label>
    </div>
  )
})
