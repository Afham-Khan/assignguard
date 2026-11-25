import { cn } from '@/shared/lib/cn'

/** Label above (with optional `required` mark and `labelAside`), the control, then the error (replacing the hint). */
export function Field({ id, label, hint, error, labelAside, required, className, children }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {label || labelAside ? (
        <div className="flex min-h-5 items-center justify-between gap-3">
          {label ? (
            <label htmlFor={id} className="text-13 font-medium text-ink">
              {label}
              {required ? (
                <span className="ml-0.5 text-danger" aria-hidden="true">
                  *
                </span>
              ) : null}
            </label>
          ) : (
            <span />
          )}
          {labelAside}
        </div>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-13 text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-13 text-ink-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export const describedBy = (id, error, hint) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined)

/** Shared look for text-like controls (Input, Textarea, Select trigger, DatePicker trigger). */
export const controlClass = (invalid) =>
  cn(
    'w-full min-w-0 rounded-md border bg-surface px-3 text-sm text-ink shadow-xs placeholder:text-ink-subtle',
    'transition-[border-color,box-shadow] duration-150 disabled:cursor-not-allowed disabled:bg-surface-sunk disabled:text-ink-subtle',
    'focus-visible:outline-none focus:border-action focus:ring-[3px] focus:ring-action-line',
    invalid ? 'border-danger focus:border-danger focus:ring-danger-soft' : 'border-line-strong hover:border-ink-subtle',
  )
