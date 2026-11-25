import { cn } from '@/shared/lib/cn'

export function Kbd({ className, children }) {
  return (
    <kbd className={cn('inline-flex h-5 min-w-5 items-center justify-center rounded border border-line-strong bg-surface-sunk px-1 font-mono text-2xs font-medium text-ink-subtle', className)}>
      {children}
    </kbd>
  )
}
