import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check } from 'lucide-react'
import { forwardRef } from 'react'
import { cn } from '@/shared/lib/cn'

export const DropdownMenu = Menu.Root
export const DropdownMenuTrigger = Menu.Trigger
export const DropdownMenuGroup = Menu.Group
export const DropdownMenuRadioGroup = Menu.RadioGroup

export const menuContentClass =
  'z-[70] min-w-[200px] overflow-hidden rounded-lg border border-line bg-surface p-1 text-sm text-ink shadow-menu data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out'

const itemClass =
  'relative flex min-h-9 cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-1.5 outline-none transition-colors duration-120 data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-hover coarse:min-h-11'

/**
 *   <DropdownMenu>
 *     <DropdownMenuTrigger asChild><IconButton icon={MoreHorizontal} label="More" /></DropdownMenuTrigger>
 *     <DropdownMenuContent align="end">
 *       <DropdownMenuItem icon={Pencil} onSelect={edit}>Edit</DropdownMenuItem>
 *       <DropdownMenuSeparator />
 *       <DropdownMenuItem icon={Trash2} danger onSelect={remove}>Delete</DropdownMenuItem>
 *     </DropdownMenuContent>
 *   </DropdownMenu>
 */
export const DropdownMenuContent = forwardRef(function DropdownMenuContent({ className, sideOffset = 6, align = 'start', ...rest }, ref) {
  return (
    <Menu.Portal>
      <Menu.Content ref={ref} sideOffset={sideOffset} align={align} collisionPadding={8} className={cn(menuContentClass, className)} {...rest} />
    </Menu.Portal>
  )
})

export const DropdownMenuItem = forwardRef(function DropdownMenuItem({ icon: IconCmp, danger, shortcut, className, children, ...rest }, ref) {
  return (
    <Menu.Item ref={ref} className={cn(itemClass, danger && 'text-danger data-[highlighted]:bg-danger-soft', className)} {...rest}>
      {IconCmp ? <IconCmp className={cn('size-4 shrink-0', danger ? 'text-danger' : 'text-ink-subtle')} aria-hidden="true" /> : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {shortcut ? <span className="text-xs text-ink-subtle">{shortcut}</span> : null}
    </Menu.Item>
  )
})

export const DropdownMenuRadioItem = forwardRef(function DropdownMenuRadioItem({ icon: IconCmp, className, children, ...rest }, ref) {
  return (
    <Menu.RadioItem ref={ref} className={cn(itemClass, 'pr-8', className)} {...rest}>
      {IconCmp ? <IconCmp className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" /> : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <Menu.ItemIndicator className="absolute right-2.5 inline-flex">
        <Check className="size-4 text-action" aria-hidden="true" />
      </Menu.ItemIndicator>
    </Menu.RadioItem>
  )
})

export const DropdownMenuCheckboxItem = forwardRef(function DropdownMenuCheckboxItem({ className, children, ...rest }, ref) {
  return (
    <Menu.CheckboxItem ref={ref} className={cn(itemClass, 'pr-8', className)} {...rest}>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <Menu.ItemIndicator className="absolute right-2.5 inline-flex">
        <Check className="size-4 text-action" aria-hidden="true" />
      </Menu.ItemIndicator>
    </Menu.CheckboxItem>
  )
})

export function DropdownMenuLabel({ className, children }) {
  return <Menu.Label className={cn('px-2.5 pb-1 pt-2 text-2xs font-semibold uppercase tracking-[0.08em] text-ink-subtle', className)}>{children}</Menu.Label>
}

export function DropdownMenuSeparator({ className }) {
  return <Menu.Separator className={cn('-mx-1 my-1 h-px bg-line', className)} />
}
