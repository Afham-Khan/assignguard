import * as TabsPrimitive from '@radix-ui/react-tabs'
import { useRef, useState } from 'react'
import { cn } from '@/shared/lib/cn'
import { useIndicator } from '@/shared/lib/useIndicator'

/**
 * In-page tabs (state, not routes) with an underline that slides to the open tab.
 *   <Tabs value={tab} onValueChange={setTab} items={[{ value: 'brief', label: 'Brief' }, { value: 'rubric', label: 'Rubric', count: 4 }]}>
 *     <TabsContent value="brief">…</TabsContent>
 *   </Tabs>
 * For tabs that are routes, use SectionTabs.
 */
export function Tabs({ items, value, defaultValue, onValueChange, children, className, listClassName, 'aria-label': ariaLabel }) {
  const listRef = useRef(null)
  const [inner, setInner] = useState(defaultValue ?? items[0]?.value)
  const current = value ?? inner
  const bar = useIndicator(listRef, '[role="tab"][data-state="active"]', `${current}|${items.map((i) => `${i.value}:${i.count ?? ''}`).join(',')}`)

  return (
    <TabsPrimitive.Root
      value={current}
      onValueChange={(v) => {
        if (value === undefined) setInner(v)
        onValueChange?.(v)
      }}
      className={className}
    >
      <div className={cn('overflow-x-auto scrollbar-none border-b border-line', listClassName)}>
        <TabsPrimitive.List ref={listRef} aria-label={ariaLabel} className="relative flex w-max min-w-full items-center gap-1">
          {items.map((t) => {
            const TIcon = t.icon
            return (
              <TabsPrimitive.Trigger
                key={t.value}
                value={t.value}
                disabled={t.disabled}
                className={cn(
                  'relative inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-t-md px-3 text-sm font-medium text-ink-muted transition-colors duration-150',
                  'hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action disabled:opacity-50',
                  'data-[state=active]:text-ink coarse:h-11',
                )}
              >
                {TIcon ? <TIcon className="size-4 shrink-0" aria-hidden="true" /> : null}
                {t.label}
                {t.count !== undefined && t.count !== null ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface-hover px-1.5 text-2xs font-semibold tabular-nums text-ink-muted">{t.count}</span>
                ) : null}
              </TabsPrimitive.Trigger>
            )
          })}
          {bar ? (
            <span aria-hidden="true" className="absolute -bottom-px h-0.5 rounded-full bg-action transition-[left,width] duration-220 ease-out" style={{ left: bar.left, width: bar.width }} />
          ) : null}
        </TabsPrimitive.List>
      </div>
      {children}
    </TabsPrimitive.Root>
  )
}

export function TabsContent({ className, ...rest }) {
  return <TabsPrimitive.Content className={cn('pt-5 focus-visible:outline-none data-[state=active]:animate-rise-in', className)} {...rest} />
}
