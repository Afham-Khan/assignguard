import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/shared/lib/cn'
import { CountUp, Stagger, StaggerItem } from '@/shared/motion'
import { IconTile } from './IconTile'
import { Skeleton } from './Skeleton'

/**
 * A change badge: "+12%" ↗ green when good. `good` defaults to up = good (flip for "late submissions").
 *   <DeltaChip value="+4" direction="up" />
 */
export function DeltaChip({ value, direction = 'up', good }) {
  const isGood = good ?? direction === 'up'
  const Icon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : ArrowRight
  const tone = direction === 'flat' ? 'bg-surface-hover text-ink-muted' : isGood ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'
  return (
    <span className={cn('inline-flex h-5 items-center gap-0.5 rounded px-1.5 text-xs font-semibold tabular-nums', tone)}>
      <Icon className="size-3.5" aria-hidden="true" />
      {value}
    </span>
  )
}

const COLS = { 1: 'sm:grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4', 5: 'sm:grid-cols-3 xl:grid-cols-5', 6: 'sm:grid-cols-3 xl:grid-cols-6' }

const valueTone = { danger: 'text-danger', warning: 'text-warning', success: 'text-success' }

/** One figure's inside, shared by FigureStrip cells and StatCard. */
function FigureBody({ item, loading }) {
  const d = item.delta
  return (
    <>
      <div className="flex min-w-0 items-center gap-2.5">
        {item.icon ? <IconTile icon={item.icon} tone={item.tone ?? 'action'} size="sm" /> : null}
        <span className="min-w-0 flex-1 truncate text-13 font-medium text-ink-muted max-sm:whitespace-normal max-sm:leading-[1.25]">{item.label}</span>
        {item.to ? <ArrowUpRight className="size-4 shrink-0 text-ink-subtle transition-colors group-hover:text-action max-sm:hidden" aria-hidden="true" /> : null}
      </div>
      <div className="mt-3 flex min-w-0 items-baseline gap-1.5">
        {loading ? (
          <Skeleton className="h-8 w-20" />
        ) : (
          <>
            <span className={cn('truncate font-display text-[28px] font-semibold leading-8 tracking-[-0.02em] text-ink', item.emphasis && valueTone[item.tone])}>
              {typeof item.value === 'number' ? <CountUp value={item.value} format={item.format} decimals={item.decimals ?? 0} /> : (item.value ?? '—')}
            </span>
            {item.unit ? <span className="text-sm text-ink-subtle">{item.unit}</span> : null}
          </>
        )}
      </div>
      {loading ? (
        <Skeleton className="mt-2.5 h-4 w-28" />
      ) : d || item.hint ? (
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-13 text-ink-subtle">
          {d ? <DeltaChip value={d.value} direction={d.direction} good={d.good} /> : null}
          {d?.label || item.hint ? (
            <span className="min-w-0 truncate max-sm:whitespace-normal" title={typeof (d?.label ?? item.hint) === 'string' ? (d?.label ?? item.hint) : undefined}>
              {d?.label ?? item.hint}
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  )
}

const cellClass = (item, card) =>
  cn(
    'group flex h-full w-full min-w-0 flex-col bg-surface px-4 py-4 text-left sm:px-5',
    card && 'rounded-xl border border-line shadow-card',
    (item.to || item.onClick) && 'transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-offset-[-2px]',
    item.selected && 'bg-action-soft hover:bg-action-soft',
  )

function FigureCell({ item, loading, card }) {
  const body = <FigureBody item={item} loading={loading} />
  if (item.to)
    return (
      <Link to={item.to} className={cellClass(item, card)}>
        {body}
      </Link>
    )
  if (item.onClick)
    return (
      <button type="button" onClick={item.onClick} aria-pressed={item.selected} className={cellClass(item, card)}>
        {body}
      </button>
    )
  return <div className={cellClass(item, card)}>{body}</div>
}

/**
 * The page's headline numbers (summary figure cards). Numbers count up; tiles stagger in.
 *   <FigureStrip items={[
 *     { label: 'To grade', value: 14, icon: ClipboardCheck, to: '/review-queue' },
 *     { label: 'Flagged', value: 3, icon: ShieldAlert, tone: 'danger', emphasis: true, hint: '≥ 40% similarity' },
 *     { label: 'Average', value: 72.4, decimals: 1, unit: '%', delta: { value: '+3.1', direction: 'up', label: 'vs last' } },
 *   ]} />
 * `variant`: "cards" (default, separate cards) · "strip" (one surface split by hairlines).
 */
export function FigureStrip({ items, loading, variant = 'cards', className }) {
  const n = Math.max(1, Math.min(items.length, 6))
  const card = variant === 'cards'
  return (
    <Stagger
      gap={0.05}
      className={cn(
        'grid grid-cols-2',
        n === 1 && 'grid-cols-1',
        COLS[n],
        card ? 'gap-3' : 'gap-px overflow-hidden rounded-xl border border-line bg-line shadow-card',
        // odd count on phones: last figure spans the row
        n % 2 === 1 && n > 1 && 'max-sm:[&>*:last-child]:col-span-2',
        className,
      )}
    >
      {items.map((item, i) => (
        <StaggerItem key={item.id ?? i} className="min-w-0">
          <FigureCell item={item} loading={loading} card={card} />
        </StaggerItem>
      ))}
    </Stagger>
  )
}

/** A single figure card (sidebars, dialogs). Same anatomy as a FigureStrip cell. */
export function StatCard({ className, loading, ...item }) {
  return (
    <div className={className}>
      <FigureCell item={item} loading={loading} card />
    </div>
  )
}
