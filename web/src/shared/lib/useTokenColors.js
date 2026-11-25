import { useMemo } from 'react'
import { useTheme } from '@/core/theme'

const read = (name) => {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()
  } catch {
    return ''
  }
}

/**
 * Resolved hex values of design tokens for libraries that need real colours (Recharts, canvas).
 * Re-reads when the theme changes, so charts follow light/dark.
 *   const c = useTokenColors(['danger', 'line', 'ink-subtle'])   →  { danger: '#c8333f', … }
 */
export function useTokenColors(names) {
  const { resolved } = useTheme()
  const key = names.join('|')
  return useMemo(
    () => Object.fromEntries(key.split('|').map((n) => [n, read(n)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, resolved],
  )
}
