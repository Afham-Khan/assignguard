import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { NavLink } from 'react-router'
import { useAppConfig } from '@/core/appConfig'
import { Logo } from '@/shared/brand/Logo'
import { cn } from '@/shared/lib/cn'
import { Tooltip } from '@/shared/ui/Tooltip'
import { navFor } from './navigation'

const ROLE_LABEL = { admin: 'Administrator', teacher: 'Teacher', student: 'Student' }

function NavItem({ item, collapsed, badge, onNavigate }) {
  const Icon = item.icon
  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group relative flex h-9 items-center gap-3 rounded-md px-2.5 text-sm font-medium transition-colors duration-150 coarse:h-11',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action',
          isActive ? 'bg-sidebar-active text-sidebar-ink' : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-ink',
          collapsed && 'justify-center px-0',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn('size-[18px] shrink-0', isActive ? 'text-sidebar-ink' : 'text-sidebar-muted group-hover:text-sidebar-ink')} strokeWidth={1.9} aria-hidden="true" />
          {collapsed ? <span className="sr-only">{item.label}</span> : <span className="min-w-0 flex-1 truncate">{item.label}</span>}
          {badge ? (
            collapsed ? (
              <span aria-hidden="true" className="absolute right-2 top-1.5 size-1.5 rounded-full bg-action" />
            ) : (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-action px-1.5 text-2xs font-semibold tabular-nums text-on-action">{badge}</span>
            )
          ) : null}
        </>
      )}
    </NavLink>
  )
  return collapsed ? (
    <Tooltip content={item.label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  )
}

/**
 * The dark ink rail. `collapsed` = icon-only (desktop); `onToggle` draws the collapse control;
 * `onNavigate` closes the mobile drawer after a pick.
 */
export function Sidebar({ user, collapsed = false, onToggle, onNavigate, badges = {}, className }) {
  const items = navFor(user?.role)
  const { config } = useAppConfig()
  const institution = config?.institution_name && config.institution_name !== (config.app_name ?? 'AssignGuard') ? config.institution_name : null
  return (
    <div className={cn('flex h-full flex-col bg-sidebar text-sidebar-ink', className)}>
      <div className={cn('flex h-[var(--topbar-h)] shrink-0 flex-col justify-center', collapsed ? 'items-center px-2' : 'items-start px-5')}>
        <NavLink to="/" onClick={onNavigate} className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action" aria-label="AssignGuard home">
          <Logo tone="sidebar" compact={collapsed} />
        </NavLink>
        {!collapsed && institution ? (
          <span className="mt-0.5 block w-full min-w-0 truncate pl-[38px] text-2xs leading-4 text-sidebar-muted" title={institution}>
            {institution}
          </span>
        ) : null}
      </div>

      <nav aria-label="Main" className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-3">
        {!collapsed && user?.role ? <p className="mb-2 px-2.5 text-2xs font-semibold uppercase tracking-[0.1em] text-sidebar-muted">{ROLE_LABEL[user.role] ?? 'Menu'}</p> : null}
        <ul className="flex flex-col gap-0.5">
          {items.map((item) => (
            <li key={item.to}>
              <NavItem item={item} collapsed={collapsed} badge={item.badge ? badges[item.badge] : undefined} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      </nav>

      {onToggle ? (
        <div className={cn('shrink-0 border-t border-sidebar-line p-3', collapsed && 'flex justify-center')}>
          <Tooltip content={collapsed ? 'Expand sidebar' : null} side="right">
            <button
              type="button"
              onClick={onToggle}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              className={cn(
                'flex h-9 items-center gap-3 rounded-md px-2.5 text-sm font-medium text-sidebar-muted transition-colors duration-150 coarse:h-11 hover:bg-sidebar-hover hover:text-sidebar-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action',
                collapsed ? 'w-9 justify-center px-0 coarse:w-11' : 'w-full',
              )}
            >
              {collapsed ? <PanelLeftOpen className="size-[18px]" aria-hidden="true" /> : <PanelLeftClose className="size-[18px]" aria-hidden="true" />}
              {collapsed ? null : 'Collapse'}
            </button>
          </Tooltip>
        </div>
      ) : null}
    </div>
  )
}
