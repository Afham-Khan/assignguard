import { ArrowLeft } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router'
import { moduleIconFor } from '@/shared/layout/navigation'
import { cn } from '@/shared/lib/cn'
import { Reveal } from '@/shared/motion'
import { IconTile } from './IconTile'

const backClass =
  'inline-flex h-7 items-center gap-1.5 rounded-md pr-2 coarse:-my-2 coarse:h-11 text-13 font-medium text-ink-muted transition-colors duration-150 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action'

/**
 * Page anatomy step 1 (header → summary figures → toolbar → content).
 *   <PageHeader title="Courses" subtitle="Fall 2026" actions={<Button icon={Plus}>New course</Button>} />
 *   <PageHeader back={{ to: '/courses/4', label: 'SE-312' }} title="Essay 2" badge={<StatusPill status="published" />} meta="Due Fri 28 Nov, 23:59" />
 * - `icon`: a lucide icon on a tile; left out, top-level pages show their module icon from navigation.js. `false` hides it.
 * - `back`: { to, label } link, or `true` for history back.
 * - `actions`: at most ONE primary button; they wrap under the title on phones.
 */
export function PageHeader({ title, subtitle, actions, back, icon, iconTone = 'action', eyebrow, badge, meta, className, children }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const Icon = icon === false ? null : (icon ?? (back ? null : moduleIconFor(pathname)))

  return (
    <Reveal className={cn('mb-6', className)}>
      {back ? (
        <div className="mb-3">
          {back === true ? (
            <button type="button" className={backClass} onClick={() => navigate(-1)}>
              <ArrowLeft className="size-4" aria-hidden="true" /> Back
            </button>
          ) : (
            <Link to={back.to} className={cn(backClass, 'max-w-full')} title={typeof back.label === 'string' ? back.label : undefined}>
              <ArrowLeft className="size-4 shrink-0" aria-hidden="true" /> <span className="truncate">{back.label ?? 'Back'}</span>
            </Link>
          )}
        </div>
      ) : null}
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          {Icon ? <IconTile icon={Icon} tone={iconTone} size="lg" className="hidden sm:inline-flex" /> : null}
          <div className="min-w-0">
            {eyebrow ? <div className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">{eyebrow}</div> : null}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="min-w-0 text-balance font-display text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-3xl">{title}</h1>
              {badge}
            </div>
            {subtitle ? <p className="mt-1 max-w-3xl text-sm text-ink-muted">{subtitle}</p> : null}
            {meta ? <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-13 text-ink-subtle">{meta}</div> : null}
          </div>
        </div>
        {actions ? <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto [&>*]:max-sm:flex-1">{actions}</div> : null}
      </header>
      {children}
    </Reveal>
  )
}
