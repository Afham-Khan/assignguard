import { useLayoutEffect, useState } from 'react'

/**
 * Position of the active item inside a strip (tab underline, segmented thumb). Re-measures when `signature` changes,
 * when the strip resizes and once web fonts finish loading.
 */
export function useIndicator(ref, selector, signature) {
  const [box, setBox] = useState(null)
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current?.querySelector(selector)
      setBox((prev) => {
        if (!el) return null
        const next = { left: el.offsetLeft, width: el.offsetWidth }
        return prev && prev.left === next.left && prev.width === next.width ? prev : next
      })
    }
    measure()
    let ro
    if (typeof ResizeObserver !== 'undefined' && ref.current) {
      ro = new ResizeObserver(measure)
      ro.observe(ref.current)
    }
    window.addEventListener('resize', measure)
    document.fonts?.ready?.then(measure)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [ref, selector, signature])
  return box
}
