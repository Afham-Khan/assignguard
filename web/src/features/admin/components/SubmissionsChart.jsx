import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCount, formatDate } from '@/core/format'
import { useTokenColors } from '@/shared/lib/useTokenColors'

function ChartTip({ active, payload, colors }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-13 shadow-menu">
      <p className="font-medium text-ink">{formatDate(p.date, 'EEE d MMM')}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-ink-muted">
        <span aria-hidden="true" className="size-2 rounded-sm" style={{ background: colors.action }} />
        <span className="tabular-nums text-ink">{formatCount(p.count)}</span> {p.count === 1 ? 'submission' : 'submissions'}
      </p>
    </div>
  )
}

/** New submissions per day (30 days, zero-filled by the API). Token colours, readable axes, a hidden table for screen readers. */
export function SubmissionsChart({ data, height = 220 }) {
  const colors = useTokenColors(['action', 'line', 'ink-subtle', 'surface', 'line-strong'])
  const max = Math.max(1, ...data.map((d) => d.count))
  // Weekly ticks, anchored on the last day so "today" is always labelled.
  const ticks = data.filter((_, i) => (data.length - 1 - i) % 7 === 0).map((d) => d.date)
  return (
    <figure className="min-w-0">
      <div style={{ height }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid vertical={false} stroke={colors.line} />
            <XAxis
              dataKey="date"
              ticks={ticks}
              tickFormatter={(d) => formatDate(d, 'd MMM')}
              tickLine={false}
              axisLine={{ stroke: colors.line }}
              tick={{ fill: colors['ink-subtle'], fontSize: 11 }}
              height={24}
            />
            <YAxis
              allowDecimals={false}
              domain={[0, Math.max(4, Math.ceil(max * 1.2))]}
              tickLine={false}
              axisLine={false}
              tick={{ fill: colors['ink-subtle'], fontSize: 11 }}
              width={40}
            />
            <Tooltip cursor={{ stroke: colors['line-strong'] }} content={<ChartTip colors={colors} />} isAnimationActive={false} />
            <Area
              type="monotone"
              dataKey="count"
              stroke={colors.action}
              strokeWidth={2}
              fill={colors.action}
              fillOpacity={0.08}
              activeDot={{ r: 4, fill: colors.action, stroke: colors.surface, strokeWidth: 2 }}
              isAnimationActive
              animationDuration={500}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>New submissions per day, last 30 days</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Submissions</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <td>{formatDate(d.date)}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
