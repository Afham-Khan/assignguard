import { Eye, EyeOff } from 'lucide-react'
import { forwardRef, useId, useState } from 'react'
import { cn } from '@/shared/lib/cn'
import { CONTROL_HEIGHT } from './Button'
import { Field, controlClass, describedBy } from './Field'

/**
 *   <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
 * `icon` sits at the start; `trailing` (unit, button) at the end.
 */
export const Input = forwardRef(function Input(
  { label, hint, error, labelAside, required, size = 'md', icon: IconCmp, trailing, id, className, containerClassName, ...rest },
  ref,
) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <Field id={inputId} label={label} hint={hint} error={error} labelAside={labelAside} required={required} className={containerClassName}>
      <div className="relative">
        {IconCmp ? <IconCmp aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" /> : null}
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, error, hint)}
          className={cn(controlClass(Boolean(error)), CONTROL_HEIGHT[size], IconCmp && 'pl-9', trailing && 'pr-11', className)}
          {...rest}
        />
        {trailing ? <div className="absolute inset-y-0 right-0 flex items-center pr-1">{trailing}</div> : null}
      </div>
    </Field>
  )
})

/** Password with a show/hide toggle. Same props as Input. */
export const PasswordInput = forwardRef(function PasswordInput(props, ref) {
  const [shown, setShown] = useState(false)
  const Icon = shown ? EyeOff : Eye
  return (
    <Input
      ref={ref}
      type={shown ? 'text' : 'password'}
      autoComplete="current-password"
      {...props}
      trailing={
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          className="relative inline-flex size-8 items-center justify-center rounded-md text-ink-subtle touch-target transition-colors hover:bg-surface-hover hover:text-ink coarse:size-10"
        >
          <Icon className="size-4" aria-hidden="true" />
        </button>
      }
    />
  )
})
