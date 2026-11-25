import { cn } from '@/shared/lib/cn'

/**
 * Label → value pairs (receipt details, assignment rules). Stacks on phones, two columns from 640px.
 *   <KeyValueList items={[{ label: 'Receipt', value: <code>AG-7Q2F-KD9M</code> }, { label: 'Size', value: '1.2 MB' }]} />
 * `columns={2}` lays pairs out in two columns from 768px.
 */
export function KeyValueList({ items, columns = 1, className }) {
  return (
    <dl className={cn('grid gap-x-8', columns === 2 && 'md:grid-cols-2', className)}>
      {items
        .filter((i) => i && !i.hidden)
        .map((item, i) => (
          <div key={item.id ?? (typeof item.label === 'string' ? item.label : i)} className="grid min-w-0 gap-0.5 border-b border-line py-2.5 last:border-b-0 sm:grid-cols-[minmax(120px,38%)_1fr] sm:gap-4">
            <dt className="text-13 text-ink-muted">{item.label}</dt>
            <dd className={cn('min-w-0 break-words text-sm text-ink', item.mono && 'font-mono text-13')}>{item.value ?? '—'}</dd>
          </div>
        ))}
    </dl>
  )
}
