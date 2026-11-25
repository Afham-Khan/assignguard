import { useEffect } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

const safeStorage = createJSONStorage(() => {
  try {
    const probe = '__ag_probe__'
    window.localStorage.setItem(probe, '1')
    window.localStorage.removeItem(probe)
    return window.localStorage
  } catch {
    const mem = new Map()
    return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) }
  }
})

/**
 * UI state only (server data lives in TanStack Query).
 * - sidebarCollapsed: desktop rail, persisted
 * - mobileNavOpen: phone/tablet drawer
 * - crumb: a page's own label for the last breadcrumb (course title instead of "Course")
 */
export const useUiStore = create(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      mobileNavOpen: false,
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      crumb: null,
      setCrumb: (crumb) => set({ crumb }),
    }),
    {
      name: 'ag-ui',
      storage: safeStorage,
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed }),
    },
  ),
)

/** Name the current page in the breadcrumbs: `useCrumb(course?.code)` (cleared on unmount). */
export function useCrumb(label) {
  const setCrumb = useUiStore((s) => s.setCrumb)
  useEffect(() => {
    setCrumb(label || null)
    return () => setCrumb(null)
  }, [label, setCrumb])
}
