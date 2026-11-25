import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import { cn } from '@/shared/lib/cn'

export const TooltipProvider = TooltipPrimitive.Provider

/**   <Tooltip content="Copy receipt code"><button…/></Tooltip>   (a TooltipProvider sits in providers.jsx) */
export function Tooltip({ content, children, side = 'top', align = 'center', delay, className }) {
  if (!content) return children
  return (
    <TooltipPrimitive.Root delayDuration={delay}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          align={align}
          sideOffset={6}
          collisionPadding={8}
          className={cn(
            'z-[80] max-w-xs rounded-md bg-ink px-2.5 py-1.5 text-xs font-medium text-surface shadow-menu data-[state=delayed-open]:animate-fade-in',
            className,
          )}
        >
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}
