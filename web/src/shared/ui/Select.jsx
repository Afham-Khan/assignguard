import * as SelectPrimitive from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import { forwardRef, useId } from 'react'
import { cn } from '@/shared/lib/cn'
import { CONTROL_HEIGHT } from './Button'
import { Field, controlClass, describedBy } from './Field'

// Radix items can't hold "" (it means "no value"); we use "" for "All"/placeholder, so encode it.
const EMPTY = '__ag_empty__'
const enc = (v) => (v === '' ? EMPTY : v)
const dec = (v) => (v === EMPTY ? '' : v)

export const selectContentClass =
  'z-[70] max-h-[min(360px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-line bg-surface text-sm text-ink shadow-menu data-[state=open]:animate-pop-in'

export const selectItemClass =
  'relative flex min-h-9 cursor-pointer select-none items-center gap-2.5 rounded-md py-1.5 pl-2.5 pr-8 outline-none transition-colors duration-120 data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-hover data-[state=checked]:font-medium coarse:min-h-11'

/**
 * The app's select (never native). Keyboard: arrows, type-ahead, Enter, Escape.
 *   <Select label="Term" options={[{ value: 'fall-26', label: 'Fall 2026' }]} value={term} onValueChange={setTerm} />
 *   <Select variant="filter" label="Status" options={…} value={status} onValueChange={setStatus} />   toolbar pill
 *   <Controller name="kind" control={control} render={({ field, fieldState }) =>
 *     <Select label="Kind" options={kinds} {...field} error={fieldState.error?.message} />} />
 * `onChange` receives the value (Controller-compatible); `onValueChange` is the same.
 * Option: { value, label, hint?, icon?, disabled? }.
 */
export const Select = forwardRef(function Select(
  {
    label,
    hint,
    error,
    required,
    options = [],
    placeholder,
    size = 'md',
    variant = 'field',
    id,
    name,
    className,
    containerClassName,
    value,
    onChange,
    onValueChange,
    onBlur,
    disabled,
    'aria-label': ariaLabel,
  },
  ref,
) {
  const autoId = useId()
  const selectId = id ?? autoId
  const current = value === undefined || value === null ? '' : String(value)
  const selected = options.find((o) => String(o.value) === current)
  const radixValue = selected ? enc(String(selected.value)) : ''
  const filter = variant === 'filter'
  const active = filter && current !== ''
  const SelIcon = selected?.icon

  const commit = (raw) => {
    const next = dec(raw)
    onChange?.(next)
    onValueChange?.(next)
  }

  const control = (
    <SelectPrimitive.Root value={radixValue} onValueChange={commit} disabled={disabled} required={required} name={name}>
      <SelectPrimitive.Trigger
        ref={ref}
        id={selectId}
        aria-label={ariaLabel ?? (filter && typeof label === 'string' ? label : undefined)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(selectId, error, hint)}
        onBlur={onBlur}
        className={cn(
          'group/select',
          filter
            ? cn(
                'inline-flex items-center gap-1.5 rounded-md border px-3 text-13 font-medium transition-colors duration-150',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-1',
                active ? 'border-action-line bg-action-soft text-action' : 'border-line-strong bg-surface text-ink shadow-xs hover:bg-surface-hover',
              )
            : cn(
                controlClass(Boolean(error)),
                'flex items-center justify-between gap-2 text-left data-[placeholder]:text-ink-subtle data-[state=open]:border-action data-[state=open]:ring-[3px] data-[state=open]:ring-action-line',
              ),
          CONTROL_HEIGHT[size],
          className,
        )}
      >
        {filter && label ? <span className={active ? 'text-action' : 'text-ink-muted'}>{label}:</span> : null}
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
          {SelIcon ? <SelIcon className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" /> : null}
          <SelectPrimitive.Value placeholder={placeholder ?? (filter ? 'All' : 'Select…')}>{selected?.label}</SelectPrimitive.Value>
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="size-4 shrink-0 text-ink-subtle transition-transform duration-150 group-data-[state=open]/select:rotate-180" aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content position="popper" sideOffset={6} collisionPadding={8} className={selectContentClass}>
          <SelectPrimitive.Viewport className="max-h-[inherit] overflow-y-auto p-1">
            {options.map((o) => {
              const OptIcon = o.icon
              return (
                <SelectPrimitive.Item key={o.value === '' ? EMPTY : o.value} value={enc(String(o.value))} disabled={o.disabled} className={selectItemClass}>
                  {OptIcon ? <OptIcon className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" /> : null}
                  <span className="min-w-0 flex-1">
                    <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                    {o.hint ? <span className="block truncate text-xs font-normal text-ink-subtle">{o.hint}</span> : null}
                  </span>
                  <SelectPrimitive.ItemIndicator className="absolute right-2.5 inline-flex">
                    <Check className="size-4 text-action" aria-hidden="true" />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              )
            })}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )

  if (filter) return <div className={cn('inline-flex', containerClassName)}>{control}</div>
  return (
    <Field id={selectId} label={label} hint={hint} error={error} required={required} className={containerClassName}>
      {control}
    </Field>
  )
})
