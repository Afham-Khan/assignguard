import { useEffect, useState } from 'react'

/**
 * The current time, re-rendering every `intervalMs` (countdowns, "due in" labels). Pauses while the tab is hidden.
 *   const now = useNow(30_000)
 */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let id = 0
    const start = () => {
      window.clearInterval(id)
      id = window.setInterval(() => setNow(new Date()), intervalMs)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date())
        start()
      } else window.clearInterval(id)
    }
    start()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [intervalMs])
  return now
}
