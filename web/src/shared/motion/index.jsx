import { Children, cloneElement, forwardRef, isValidElement, useLayoutEffect, useRef } from 'react'
import { cn } from '@/shared/lib/cn'

/**
 * Motion system (ARCHITECTURE §8): opacity + 6px rise, 160–260ms, cubic-bezier(0.22,1,0.36,1). No scale, no bounce.
 * Plain CSS keyframes (`animate-rise-in`); prefers-reduced-motion cuts them in globals.css.
 *
 *   <Reveal>…</Reveal>                    one block fades up on mount
 *   <Stagger className="grid …">          children enter one after another (≤ 12 staggered)
 *     <StaggerItem>…</StaggerItem>
 *   </Stagger>
 *   <tr style={staggerStyle(i)} className="animate-rise-in">   cheap per-row stagger
 */

export const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'

export const Reveal = forwardRef(function Reveal({ delay = 0, className, style, children, as: Comp = 'div', ...rest }, ref) {
  return (
    <Comp ref={ref} className={cn('animate-rise-in', className)} style={delay ? { ...style, animationDelay: `${delay}s` } : style} {...rest}>
      {children}
    </Comp>
  )
})

/** Children that are StaggerItem enter `gap` seconds apart (default 40ms), capped at 12 steps. */
export function Stagger({ gap = 0.04, delay = 0, children, as: Comp = 'div', ...rest }) {
  let index = 0
  const items = Children.map(children, (child) => {
    if (!isValidElement(child) || child.type !== StaggerItem) return child
    const at = delay + Math.min(index++, 12) * gap
    return cloneElement(child, { style: { ...child.props.style, animationDelay: `${at}s` } })
  })
  return <Comp {...rest}>{items}</Comp>
}

export const StaggerItem = forwardRef(function StaggerItem({ children, as: Comp = 'div', className, ...rest }, ref) {
  return (
    <Comp ref={ref} className={cn('animate-rise-in', className)} {...rest}>
      {children}
    </Comp>
  )
})

/** CSS-only stagger for long lists (table rows): put on each row with its index. */
export const staggerStyle = (index, step = 18, max = 12) => ({ animationDelay: `${Math.min(index, max) * step}ms` })

export const prefersReducedMotion = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

const defaultFormat = (n) => new Intl.NumberFormat('en').format(n)

/**
 * A number that counts from its previous value (0 on first show) with an ease-out curve. Each frame writes the
 * text node directly, so React renders once per value. Reduced motion shows the final value at once.
 *   <CountUp value={128} />   <CountUp value={82.5} decimals={1} format={(n) => `${n.toFixed(1)}%`} />
 */
export function CountUp({ value, duration = 900, format = defaultFormat, decimals = 0, className }) {
  const ref = useRef(null)
  const from = useRef(0)
  const formatRef = useRef(format)

  useLayoutEffect(() => {
    formatRef.current = format
  })

  useLayoutEffect(() => {
    const node = ref.current?.firstChild
    const write = (n) => {
      if (node) node.nodeValue = formatRef.current(n)
    }
    if (prefersReducedMotion() || !Number.isFinite(value) || from.current === value) {
      from.current = value
      write(value)
      return undefined
    }
    const start = performance.now()
    const origin = from.current
    const factor = 10 ** decimals
    let raf = 0
    write(origin)
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 4)
      write(Math.round((origin + (value - origin) * eased) * factor) / factor)
      if (p < 1) raf = requestAnimationFrame(tick)
      else from.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      from.current = value
      write(value)
    }
  }, [value, duration, decimals])

  return (
    <span ref={ref} className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {format(value)}
    </span>
  )
}
