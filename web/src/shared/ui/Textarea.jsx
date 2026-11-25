import { forwardRef, useId } from 'react'
import { cn } from '@/shared/lib/cn'
import { Field, controlClass, describedBy } from './Field'

/**   <Textarea label="Note to teacher" rows={3} maxLength={500} showCount value={…} {...register('note')} /> */
export const Textarea = forwardRef(function Textarea(
  { label, hint, error, labelAside, required, id, rows = 4, className, containerClassName, showCount, maxLength, value, ...rest },
  ref,
) {
  const autoId = useId()
  const inputId = id ?? autoId
  const count = typeof value === 'string' ? value.length : null
  return (
    <Field
      id={inputId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={containerClassName}
      labelAside={
        labelAside ??
        (showCount && maxLength && count !== null ? (
          <span className={cn('text-xs tabular-nums', count > maxLength * 0.9 ? 'text-warning' : 'text-ink-subtle')}>
            {count} / {maxLength}
          </span>
        ) : null)
      }
    >
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        maxLength={maxLength}
        value={value}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(inputId, error, hint)}
        className={cn(controlClass(Boolean(error)), 'block resize-y py-2 leading-relaxed', className)}
        {...rest}
      />
    </Field>
  )
})
