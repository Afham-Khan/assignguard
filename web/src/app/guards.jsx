import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router'
import { wasSignedOut, hasRole, homeFor, safeNext, useMe } from '@/core/auth'
import { AccessDenied, BootScreen, OfflineScreen } from '@/shared/layout/StatusScreens'

/** Signed-in routes. No session → /login?next=<here>. Session check failing (API down) → retry screen. */
export function RequireAuth({ children }) {
  const { user, isPending, isError, error, refetch, isFetching } = useMe()
  const location = useLocation()
  if (isPending) return <BootScreen />
  if (isError && !user) return <OfflineScreen onRetry={() => refetch()} retrying={isFetching} message={error?.status >= 500 ? undefined : error?.message} />
  if (!user) {
    if (wasSignedOut()) return <Navigate to="/login" replace />
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/login${next && next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} replace />
  }
  return children ?? <Outlet />
}

/** Role gate inside the shell: <RequireRole roles={['teacher', 'admin']} />. Wrong role → 403 view (shell stays). */
export function RequireRole({ roles, children }) {
  const { user } = useMe()
  if (!hasRole(user, ...roles)) return <AccessDenied />
  return children ?? <Outlet />
}

/** Sign-in pages: an existing session goes straight to ?next= or its home. A failing session check still shows the form. */
export function GuestOnly({ children }) {
  const { user, isPending, failureCount } = useMe()
  const [sp] = useSearchParams()
  // Wait for the first answer only; if the API is down (retrying), show the form rather than a spinner.
  if (isPending && failureCount === 0) return <BootScreen />
  if (user) return <Navigate to={safeNext(sp.get('next')) ?? homeFor(user)} replace />
  return children ?? <Outlet />
}

/** "/" → the user's home (admin → /admin, everyone else → /dashboard). */
export function HomeRedirect() {
  const { user } = useMe()
  return <Navigate to={homeFor(user)} replace />
}
