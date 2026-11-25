import { useLayoutEffect, useRef } from 'react'

// A menu item unmounts with its menu, so focus goes back to the menu's trigger (Radix labels the menu with it).
const resolve = (el) => {
  if (!el || el === document.body) return null
  const menu = el.closest?.('[role="menu"]')
  const triggerId = menu?.getAttribute('aria-labelledby')
  return (triggerId && document.getElementById(triggerId)) || el
}

/**
 * Focus return for overlays opened without a Radix Trigger (from a menu item, row action, shortcut):
 * remembers what had focus when `open` turned true and restores it on close.
 *   const onCloseAutoFocus = useReturnFocus(open)  →  <Content onCloseAutoFocus={onCloseAutoFocus}>
 */
export function useReturnFocus(open) {
  const target = useRef(null)
  useLayoutEffect(() => {
    if (open) target.current = resolve(document.activeElement)
  }, [open])
  return (event) => {
    const el = target.current
    target.current = null
    if (el && el.isConnected && typeof el.focus === 'function') {
      event.preventDefault()
      el.focus({ preventScroll: true })
    }
  }
}
