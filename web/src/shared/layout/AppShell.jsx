import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { createContext, useContext, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useMe } from '@/core/auth'
import { useUiStore } from '@/core/store'
import { cn } from '@/shared/lib/cn'
import { useReturnFocus } from '@/shared/lib/useReturnFocus'
import { overlayClass } from '@/shared/ui/Dialog'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

/** Feature-owned pieces of the frame, filled in by the app layer: { notifications({ unread, preview }), search({ user, preview }) }. */
export const ShellSlots = createContext({})

/**
 * Signed-in frame: dark ink sidebar (collapsible ≥ 1024px, off-canvas drawer below with focus trap via Radix Dialog),
 * sticky topbar with breadcrumbs, then the page. `previewUser` renders the shell without a session (/dev/ui).
 */
export function AppShell({ previewUser, children }) {
  const { user: me } = useMe({ enabled: !previewUser })
  const user = previewUser ?? me
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggle = useUiStore((s) => s.toggleSidebar)
  const drawerOpen = useUiStore((s) => s.mobileNavOpen)
  const setDrawer = useUiStore((s) => s.setMobileNavOpen)
  const { pathname } = useLocation()
  const slots = useContext(ShellSlots)
  const onDrawerCloseFocus = useReturnFocus(drawerOpen)

  useEffect(() => setDrawer(false), [pathname, setDrawer])

  return (
    <div className="min-screen-h bg-canvas" style={{ '--sidebar-w': collapsed ? '68px' : '248px' }}>
      <a
        href="#main"
        className="sr-only z-[90] rounded-md bg-surface px-3 py-2 text-sm font-medium text-ink shadow-menu focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-w)] transition-[width] duration-220 ease-out lg:block">
        <Sidebar user={user} collapsed={collapsed} onToggle={toggle} className="border-r border-sidebar-line pl-safe" />
      </aside>

      <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawer}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className={cn(overlayClass, 'lg:hidden')} />
          <DialogPrimitive.Content
            className="fixed inset-y-0 left-0 z-[60] w-[280px] max-w-[85vw] shadow-sheet focus:outline-none data-[state=open]:animate-sheet-in-start data-[state=closed]:animate-sheet-out-start lg:hidden"
            aria-describedby={undefined}
            onCloseAutoFocus={onDrawerCloseFocus}
          >
            <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
            <Sidebar user={user} onNavigate={() => setDrawer(false)} className="border-r border-sidebar-line pl-safe pt-safe" />
            <DialogPrimitive.Close
              aria-label="Close menu"
              className="absolute right-2 top-[calc(10px+var(--safe-top))] inline-flex size-10 items-center justify-center rounded-md text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              <X className="size-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <div className="min-w-0 transition-[padding] duration-220 ease-out lg:pl-[var(--sidebar-w)]">
        <Topbar user={user} onOpenNav={() => setDrawer(true)} preview={Boolean(previewUser)} notifications={slots.notifications} search={slots.search} />
        <main id="main" tabIndex={-1} className="min-w-0 focus:outline-none">
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  )
}
