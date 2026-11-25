import { useLayoutEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'
import { cn } from '@/shared/lib/cn'
import { useIndicator } from '@/shared/lib/useIndicator'

/**
 * Route tabs inside one page (Course: Assignments · Students · Gradebook …). Each item is its own URL.
 *   <SectionTabs aria-label="Course sections" items={[{ to: `/courses/${id}/assignments`, label: 'Assignments', icon: FileText, count: 6 }]} />
 * `end` on an item makes it match exactly. The strip scrolls sideways on phones and keeps the active tab in view.
 */
export function SectionTabs({ items, actions, className, 'aria-label': ariaLabel }) {
  const navRef = useRef(null)
  const stripRef = useRef(null)
  const { pathname } = useLocation()
  const signature = `${pathname}|${items.map((i) => `${i.to}:${i.label}:${i.count ?? ''}`).join('|')}`
  const bar = useIndicator(navRef, '[aria-current="page"]', signature)

  useLayoutEffect(() => {
    const el = navRef.current?.querySelector('[aria-current="page"]')
    const strip = stripRef.current
    if (el && strip && strip.scrollWidth > strip.clientWidth) strip.scrollLeft = el.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2
  }, [signature])

  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-line', className)}>
      <div ref={stripRef} className="-mb-px min-w-0 max-w-full overflow-x-auto scrollbar-none">
        <nav ref={navRef} aria-label={ariaLabel} className="relative flex w-max items-center gap-1">
          {items.map((item) => {
            const TIcon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'relative inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-t-md px-3 text-sm font-medium transition-colors duration-150',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action',
                    isActive ? 'text-ink' : 'text-ink-muted hover:text-ink',
                  )
                }
              >
                {TIcon ? <TIcon className="size-4 shrink-0" aria-hidden="true" /> : null}
                {item.label}
                {item.count ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-action-soft px-1.5 text-2xs font-semibold tabular-nums text-action">{item.count}</span>
                ) : null}
              </NavLink>
            )
          })}
          {bar ? <span aria-hidden="true" className="absolute bottom-0 h-0.5 rounded-full bg-action transition-[left,width] duration-220 ease-out" style={{ left: bar.left, width: bar.width }} /> : null}
        </nav>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2 pb-2">{actions}</div> : null}
    </div>
  )
}
