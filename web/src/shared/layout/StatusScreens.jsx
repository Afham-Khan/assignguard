import { ArrowLeft, Compass, Lock, RefreshCw, TriangleAlert } from 'lucide-react'
import { Link, isRouteErrorResponse, useRouteError } from 'react-router'
import { Logo, LogoMark } from '@/shared/brand/Logo'
import { Button } from '@/shared/ui/Button'
import { Reveal } from '@/shared/motion'
import { Spinner } from '@/shared/ui/Spinner'

/** Full-screen wait while the session is checked. */
export function BootScreen() {
  return (
    <div className="min-screen-h flex flex-col items-center justify-center gap-5 bg-canvas" role="status" aria-label="Loading AssignGuard">
      <LogoMark className="size-9 text-action" />
      <Spinner size="sm" label={false} className="text-ink-subtle" />
    </div>
  )
}

function Frame({ icon: Icon, tone = 'neutral', code, title, description, children, bare }) {
  const tile = tone === 'danger' ? 'bg-danger-soft text-danger' : tone === 'warning' ? 'bg-warning-soft text-warning' : 'bg-surface-hover text-ink-muted'
  return (
    <div className={bare ? 'flex items-center justify-center px-6 py-20' : 'min-screen-h flex flex-col bg-canvas px-6'}>
      {bare ? null : (
        <div className="py-6">
          <Link to="/" className="inline-flex rounded-md" aria-label="AssignGuard home">
            <Logo size="sm" />
          </Link>
        </div>
      )}
      <Reveal className={bare ? 'w-full max-w-md text-center' : 'mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center pb-24 text-center'}>
        <span className={`mx-auto mb-5 inline-flex size-12 items-center justify-center rounded-xl ${tile}`}>
          <Icon className="size-[22px]" strokeWidth={1.8} aria-hidden="true" />
        </span>
        {code ? <p className="mb-1 font-mono text-13 text-ink-subtle">{code}</p> : null}
        <h1 className="font-display text-2xl font-semibold text-ink">{title}</h1>
        {description ? <p className="mt-2 text-sm text-ink-muted">{description}</p> : null}
        {children ? <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{children}</div> : null}
      </Reveal>
    </div>
  )
}

export function NotFoundPage({ bare }) {
  return (
    <Frame bare={bare} icon={Compass} code="404" title="This page doesn't exist" description="The link may be old, or the page moved. Check the address or go back to your dashboard.">
      <Button asChild variant="secondary" icon={ArrowLeft}>
        <Link to="/">Back to dashboard</Link>
      </Button>
    </Frame>
  )
}

export function AccessDenied() {
  return (
    <Frame bare icon={Lock} tone="warning" code="403" title="You don't have access to this page" description="It belongs to another role. If you think this is wrong, ask your administrator.">
      <Button asChild variant="secondary" icon={ArrowLeft}>
        <Link to="/">Back to dashboard</Link>
      </Button>
    </Frame>
  )
}

/** Full-screen "can't reach the server" (session check failed for a reason other than 401). */
export function OfflineScreen({ onRetry, retrying, message }) {
  return (
    <Frame icon={TriangleAlert} tone="danger" title="Can't reach AssignGuard" description={message ?? 'The server did not answer. Check your connection and try again.'}>
      <Button icon={RefreshCw} loading={retrying} onClick={onRetry}>
        Try again
      </Button>
    </Frame>
  )
}

/** errorElement for the route tree: 404s, failed lazy chunks (after a deploy) and render errors. */
export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />
  const chunk = /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(String(error?.message ?? ''))
  if (import.meta.env.DEV) console.error(error)
  return (
    <Frame
      icon={TriangleAlert}
      tone="danger"
      title={chunk ? 'A new version is available' : 'Something went wrong'}
      description={chunk ? 'Reload to get the latest version of AssignGuard.' : 'This page hit an unexpected error. Reloading usually fixes it.'}
    >
      <Button icon={RefreshCw} onClick={() => window.location.reload()}>
        Reload
      </Button>
      <Button asChild variant="secondary">
        <Link to="/">Go to dashboard</Link>
      </Button>
    </Frame>
  )
}
