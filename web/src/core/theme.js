import { useEffect } from 'react'
import { create } from 'zustand'

/** Theme preference: 'light' (Iris) · 'dark' (Night) · 'system'. Keep the key in sync with index.html's boot script. */
export const THEME_KEY = 'ag-theme'
const THEME_COLOR = { light: '#f4f3f8', dark: '#0f0e15' }

const readPref = () => {
  try {
    const v = window.localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

const systemDark = () => {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

export const resolveTheme = (pref) => (pref === 'dark' || (pref === 'system' && systemDark()) ? 'dark' : 'light')

export const applyTheme = (pref) => {
  const resolved = resolveTheme(pref)
  const root = document.documentElement
  root.setAttribute('data-theme', resolved)
  root.style.colorScheme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[resolved])
  return resolved
}

export const useThemeStore = create((set) => ({
  preference: typeof window === 'undefined' ? 'system' : readPref(),
  resolved: typeof window === 'undefined' ? 'light' : resolveTheme(readPref()),
  setPreference: (preference) => {
    try {
      if (preference === 'system') window.localStorage.removeItem(THEME_KEY)
      else window.localStorage.setItem(THEME_KEY, preference)
    } catch {
      /* private mode: lasts this visit */
    }
    set({ preference, resolved: applyTheme(preference) })
  },
}))

/** Mounted once (providers): follows the OS while the preference is 'system'. */
export function useThemeSync() {
  const preference = useThemeStore((s) => s.preference)
  useEffect(() => {
    useThemeStore.setState({ resolved: applyTheme(preference) })
    if (preference !== 'system' || !window.matchMedia) return undefined
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => useThemeStore.setState({ resolved: applyTheme('system') })
    if (mq.addEventListener) mq.addEventListener('change', onChange)
    else mq.addListener(onChange)
    return () => (mq.removeEventListener ? mq.removeEventListener('change', onChange) : mq.removeListener(onChange))
  }, [preference])
}

export const useTheme = () => {
  const preference = useThemeStore((s) => s.preference)
  const resolved = useThemeStore((s) => s.resolved)
  const setPreference = useThemeStore((s) => s.setPreference)
  return { preference, resolved, setPreference }
}
