import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/shared/lib/cn'
import { useReturnFocus } from '@/shared/lib/useReturnFocus'
import { IconTile } from './IconTile'

const SIZES = { sm: 'sm:max-w-[28rem]', md: 'sm:max-w-[34rem]', lg: 'sm:max-w-[46rem]', xl: 'sm:max-w-[56rem]' }

/** Overlay + panels share z-60; the one opened last stacks on top by DOM order. Menus z-70, tooltips z-80. */
export const overlayClass = 'fixed inset-0 z-[60] bg-overlay data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out'

export const closeButtonClass =
  'inline-flex size-9 shrink-0 items-center justify-center rounded-md text-ink-subtle transition-colors duration-150 hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action coarse:size-11'

/**
 *   <Dialog open={open} onOpenChange={setOpen} title="Join a course" description="…" footer={<Button>Join</Button>}>…</Dialog>
 * Focus trapped, Escape closes, focus returns to the trigger. Centred from 640px, a bottom sheet below.
 * Props: size sm|md|lg|xl, icon + iconTone (IconTile above the title), trigger, hideClose.
 */
export function Dialog({ open, onOpenChange, title, description, children, footer, size = 'md', icon, iconTone, trigger, hideClose, className }) {
  const onCloseAutoFocus = useReturnFocus(open)
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            'fixed z-[60] flex flex-col bg-surface shadow-sheet ring-1 ring-line focus:outline-none',
            'inset-x-0 bottom-0 max-h-[92vh] rounded-t-2xl pb-safe data-[state=open]:animate-sheet-in-bottom data-[state=closed]:animate-sheet-out-bottom',
            'sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[calc(100vh-48px)] sm:w-[calc(100vw-48px)] sm:rounded-2xl sm:pb-0',
            'sm:data-[state=open]:animate-dialog-in sm:data-[state=closed]:animate-dialog-out',
            SIZES[size],
            className,
          )}
        >
          <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-strong sm:hidden" aria-hidden="true" />
          <div className="flex shrink-0 items-start justify-between gap-4 px-5 pb-2 pt-4 sm:px-6 sm:pt-5">
            <div className="flex min-w-0 items-start gap-3.5">
              {icon ? <IconTile icon={icon} tone={iconTone} size="md" /> : null}
              <div className="min-w-0 pt-0.5">
                <DialogPrimitive.Title className="font-display text-lg font-semibold text-ink">{title}</DialogPrimitive.Title>
                {description ? (
                  <DialogPrimitive.Description className="mt-1 text-sm text-ink-muted">{description}</DialogPrimitive.Description>
                ) : (
                  <DialogPrimitive.Description className="sr-only">{typeof title === 'string' ? title : ''}</DialogPrimitive.Description>
                )}
              </div>
            </div>
            {hideClose ? null : (
              <DialogPrimitive.Close aria-label="Close" className={cn(closeButtonClass, '-mr-2 -mt-1')}>
                <X className="size-[18px]" aria-hidden="true" />
              </DialogPrimitive.Close>
            )}
          </div>
          {children ? <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 sm:px-6">{children}</div> : null}
          {footer ? (
            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line px-5 py-3.5 sm:flex-row sm:justify-end sm:px-6">{footer}</div>
          ) : (
            <div className="h-4 shrink-0" />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export const DialogClose = DialogPrimitive.Close
