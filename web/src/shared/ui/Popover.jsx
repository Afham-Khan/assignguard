import * as PopoverPrimitive from '@radix-ui/react-popover'
import { forwardRef } from 'react'
import { cn } from '@/shared/lib/cn'

export const Popover = PopoverPrimitive.Root
export const PopoverTrigger = PopoverPrimitive.Trigger
export const PopoverAnchor = PopoverPrimitive.Anchor
export const PopoverClose = PopoverPrimitive.Close

/**   <Popover><PopoverTrigger asChild>…</PopoverTrigger><PopoverContent align="end">…</PopoverContent></Popover> */
export const PopoverContent = forwardRef(function PopoverContent({ className, align = 'start', sideOffset = 6, ...rest }, ref) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        ref={ref}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn(
          'z-[70] max-w-[calc(100vw-16px)] rounded-lg border border-line bg-surface p-3 text-sm text-ink shadow-menu focus:outline-none data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out',
          className,
        )}
        {...rest}
      />
    </PopoverPrimitive.Portal>
  )
})
