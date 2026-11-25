import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useRef } from 'react'
import { cn } from '@/shared/lib/cn'
import { useReturnFocus } from '@/shared/lib/useReturnFocus'
import { closeButtonClass, overlayClass } from './Dialog'
import { IconTile } from './IconTile'

const WIDTHS = { sm: 'md:w-[400px]', md: 'md:w-[480px]', lg: 'md:w-[640px]', xl: 'md:w-[820px]' }

/** Footer layout: quiet actions at the start, the one primary action at the end. */
export function SheetActions({ start, children, className }) {
  return (
    <div className={cn('flex w-full items-center justify-between gap-2', className)}>
      <div className="flex min-w-0 items-center gap-2">{start}</div>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:flex-none">{children}</div>
    </div>
  )
}

/**
 * Detail and edit flows beside the list: an inset panel from the end edge on ≥ 768px, a bottom sheet on phones.
 * While it slides out it keeps showing what it showed, so callers can clear their record on close.
 *   <SideSheet open={!!user} onOpenChange={(o) => !o && setUser(null)} title={user?.name} icon={UserRound}
 *     status={<StatusPill status="active" />} footer={<SheetActions start={…}><Button>Save</Button></SheetActions>}>…</SideSheet>
 */
export function SideSheet({ open, onOpenChange, title, description, status, icon, children, footer, size = 'md', trigger }) {
  const live = { title, description, status, icon, children, footer }
  const shown = useRef(live)
  if (open) shown.current = live
  const view = open ? live : shown.current
  const onCloseAutoFocus = useReturnFocus(open)

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            'fixed z-[60] flex flex-col overflow-hidden bg-surface shadow-sheet ring-1 ring-line focus:outline-none',
            'inset-x-0 bottom-0 max-h-[92vh] rounded-t-2xl pb-safe data-[state=open]:animate-sheet-in-bottom data-[state=closed]:animate-sheet-out-bottom',
            'md:inset-x-auto md:bottom-2 md:right-2 md:top-2 md:max-h-none md:max-w-[calc(100vw-16px)] md:rounded-2xl md:pb-0',
            'md:data-[state=open]:animate-sheet-in-end md:data-[state=closed]:animate-sheet-out-end',
            WIDTHS[size],
          )}
        >
          <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-strong md:hidden" aria-hidden="true" />
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4 md:px-6">
            <div className="flex min-w-0 items-start gap-3">
              {view.icon ? <IconTile icon={view.icon} size="md" /> : null}
              <div className="min-w-0">
                <div className="flex min-h-9 flex-wrap items-center gap-x-2.5 gap-y-1">
                  <DialogPrimitive.Title className="min-w-0 font-display text-lg font-semibold text-ink">{view.title}</DialogPrimitive.Title>
                  {view.status ?? null}
                </div>
                {view.description ? (
                  <DialogPrimitive.Description className="text-sm text-ink-muted">{view.description}</DialogPrimitive.Description>
                ) : (
                  <DialogPrimitive.Description className="sr-only">{typeof view.title === 'string' ? view.title : ''}</DialogPrimitive.Description>
                )}
              </div>
            </div>
            <DialogPrimitive.Close aria-label="Close" className={cn(closeButtonClass, '-mr-2')}>
              <X className="size-[18px]" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 md:px-6">{view.children}</div>
          {view.footer ? (
            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line bg-surface px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end md:px-6">{view.footer}</div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
