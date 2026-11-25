import { Bell, ChevronRight, LogOut, Menu, Monitor, Moon, Search, ShieldCheck, Sun, UserRound } from 'lucide-react'
import { Fragment } from 'react'
import { Link, useMatches, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useLogout } from '@/core/auth'
import { useUiStore } from '@/core/store'
import { useTheme } from '@/core/theme'
import { cn } from '@/shared/lib/cn'
import { Avatar } from '@/shared/ui/Avatar'
import { Badge } from '@/shared/ui/Badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/DropdownMenu'
import { IconButton } from '@/shared/ui/IconButton'

/**
 * Crumbs come from route `handle.crumb`; a page renames the last one (or replaces it with several) via useCrumb():
 *   useCrumb(course?.code)   ·   useCrumb([{ label: 'SE-312', to: '/courses/4' }, { label: 'Essay 2' }])
 */
export function Breadcrumbs({ className }) {
  const matches = useMatches()
  const override = useUiStore((s) => s.crumb)
  let crumbs = matches.filter((m) => m.handle?.crumb).map((m) => ({ label: m.handle.crumb, to: m.pathname }))
  if (override && crumbs.length) {
    const head = crumbs.slice(0, -1)
    crumbs = Array.isArray(override) ? [...head, ...override] : [...head, { ...crumbs[crumbs.length - 1], label: override }]
  }
  // No crumbs (404): keep the empty slot so the search and account controls stay right-aligned.
  if (!crumbs.length) return <div aria-hidden="true" className={cn('min-w-0', className)} />
  return (
    <nav aria-label="Breadcrumb" className={cn('min-w-0', className)}>
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1
          return (
            <Fragment key={`${c.to ?? ''}-${i}`}>
              {i ? <ChevronRight className="size-3.5 shrink-0 text-ink-subtle max-md:hidden" aria-hidden="true" /> : null}
              <li className={cn('min-w-0', !last && 'max-md:hidden', last ? 'truncate' : 'shrink-0')}>
                {last || !c.to ? (
                  <span aria-current={last ? 'page' : undefined} title={last && typeof c.label === 'string' ? c.label : undefined} className={cn('truncate', last ? 'font-medium text-ink' : 'text-ink-muted')}>
                    {c.label}
                  </span>
                ) : (
                  <Link to={c.to} className="rounded text-ink-muted transition-colors hover:text-ink">
                    {c.label}
                  </Link>
                )}
              </li>
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}

const THEME_ICON = { light: Sun, dark: Moon, system: Monitor }

function ThemeMenu() {
  const { preference, resolved, setPreference } = useTheme()
  const Icon = preference === 'system' ? THEME_ICON[resolved] : THEME_ICON[preference]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton icon={Icon} label="Theme" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[168px]">
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={preference} onValueChange={setPreference}>
          <DropdownMenuRadioItem value="light" icon={Sun}>
            Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark" icon={Moon}>
            Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system" icon={Monitor}>
            System
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const ROLE = { admin: { label: 'Admin', tone: 'danger' }, teacher: { label: 'Teacher', tone: 'action' }, student: { label: 'Student', tone: 'info' } }

function UserMenu({ user, preview }) {
  const navigate = useNavigate()
  const logout = useLogout()
  const signOut = () => {
    if (preview) return toast.info('Sign out is disabled in the UI preview.')
    logout.mutate()
    return undefined
  }
  const role = ROLE[user?.role]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className="flex h-9 items-center gap-2 rounded-md pl-1 pr-1 transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action data-[state=open]:bg-surface-hover lg:pr-2 coarse:h-11 coarse:min-w-11 coarse:justify-center"
        >
          <Avatar name={user?.name} size="sm" />
          <span className="hidden max-w-[160px] truncate text-sm font-medium text-ink lg:block">{user?.name}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="flex items-center gap-3 px-2.5 py-2.5">
          <Avatar name={user?.name} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{user?.name}</p>
            <p className="truncate text-xs text-ink-muted">{user?.email}</p>
          </div>
          {role ? (
            <Badge tone={role.tone} size="sm">
              {role.label}
            </Badge>
          ) : null}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={UserRound} onSelect={() => navigate('/settings/profile')}>
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem icon={ShieldCheck} onSelect={() => navigate('/settings/security')}>
          Security
        </DropdownMenuItem>
        <DropdownMenuItem icon={Bell} onSelect={() => navigate('/notifications')}>
          Notifications
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={LogOut} onSelect={signOut} disabled={logout.isPending}>
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** `notifications({ unread, preview })` renders the bell; the app layer supplies it so shared/ never imports a feature. */
export function Topbar({ user, onOpenNav, preview, notifications }) {
  const unread = user?.unread_notifications ?? 0
  return (
    <header className="sticky-safe top-0 z-40 border-b border-line bg-canvas pt-safe">
      <div className="flex h-[var(--topbar-h)] items-center gap-2 px-3 sm:px-5 lg:px-8">
        <IconButton icon={Menu} label="Open menu" className="lg:hidden" onClick={onOpenNav} tooltip={false} />
        <Breadcrumbs className="mr-auto min-w-0 flex-1 pl-1 lg:pl-0" />
        <button
          type="button"
          onClick={() => toast.info('Search is coming soon')}
          className="hidden h-9 w-56 items-center gap-2 rounded-md border coarse:h-11 border-line bg-surface px-3 text-sm text-ink-subtle shadow-xs transition-colors hover:border-line-strong hover:text-ink-muted md:flex lg:w-64"
        >
          <Search className="size-4" aria-hidden="true" />
          <span className="flex-1 text-left">Search</span>
        </button>
        <div className="flex items-center gap-0.5">
          {notifications ? notifications({ unread, preview }) : null}
          <ThemeMenu />
          <span aria-hidden="true" className="mx-1.5 h-5 w-px bg-line max-sm:hidden" />
          <UserMenu user={user} preview={preview} />
        </div>
      </div>
    </header>
  )
}
