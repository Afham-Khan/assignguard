import { QueryClientProvider } from '@tanstack/react-query'
import { authKeys } from '@/core/auth'
import { setUnauthorizedHandler } from '@/core/http'
import { queryClient } from '@/core/query'
import { useThemeSync } from '@/core/theme'
import { CommandPalette } from '@/features/search/CommandPalette'
import { NotificationsPopover } from '@/features/notifications/components/NotificationsPopover'
import { ShellSlots } from '@/shared/layout/AppShell'
import { Toaster } from '@/shared/ui/Toaster'
import { router } from './router'
import { TooltipProvider } from '@/shared/ui/Tooltip'

const PUBLIC = ['/login', '/register', '/forgot-password', '/reset-password', '/verify', '/dev/ui']

/** Any 401 from a signed-in call: forget the session and go to /login?next=<here> (once). */
let redirecting = false
setUnauthorizedHandler(() => {
  queryClient.setQueryData(authKeys.me, null)
  const { pathname, search } = window.location
  if (redirecting || PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return
  redirecting = true
  Promise.resolve(router.navigate(`/login?next=${encodeURIComponent(pathname + search)}`, { replace: true })).finally(() => {
    redirecting = false
  })
})

const SHELL_SLOTS = {
  notifications: (props) => <NotificationsPopover {...props} />,
  search: (props) => <CommandPalette {...props} />,
}

function ThemeSync() {
  useThemeSync()
  return null
}

export function Providers({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={400} skipDelayDuration={200}>
        <ShellSlots.Provider value={SHELL_SLOTS}>
          <ThemeSync />
          {children}
          <Toaster />
        </ShellSlots.Provider>
      </TooltipProvider>
    </QueryClientProvider>
  )
}
