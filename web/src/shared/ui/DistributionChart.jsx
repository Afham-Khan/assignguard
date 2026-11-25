import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTokenColors } from '@/shared/lib/useTokenColors'
import { cn } from '@/shared/lib/cn'

const TONES = ['action', 'success', 'warning', 'danger', 'info', 'ink-subtle']

function ChartTip({ active, payload, unit, colors }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-13 shadow-menu">
      <p className="font-medium text-ink">{p.label}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-ink-muted">
        <span aria-hidden="true" className="size-2 rounded-sm" style={{ background: colors[p.tone ?? 'action'] }} />
        <span className="tabular-nums text-ink">{p.count}</span> {p.count === 1 ? unit.one : unit.many}
        {p.note ? <span className="text-ink-subtle">· {p.note}</span> : null}
      </p>
    </div>
  )
}

/**
 * Import directly (not from the ui barrel) so Recharts loads only on pages with charts.
 * A single-series histogram (score or similarity buckets). Bars take a token tone each (band colours);
 * axes, grid and text use ink/line tokens and follow the theme. A visually hidden table carries the numbers.
 *   <DistributionChart label="Score distribution" xLabel="Final score (%)"
 *     data={[{ label: '0–9', count: 2, tone: 'action' }, …]} unit={{ one: 'student', many: 'students' }} />
 */
export function DistributionChart({ data, label, xLabel, yLabel = 'Students', unit = { one: 'student', many: 'students' }, height = 200, className }) {
  const colors = useTokenColors([...TONES, 'line', 'surface-hover'])
  const max = Math.max(1, ...data.map((d) => d.count))
  const step = max <= 4 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : max <= 50 ? 10 : Math.pow(10, Math.floor(Math.log10(max)))
  const top = Math.max(4, Math.ceil(max / step) * step)
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
  return (
    <figure className={cn('min-w-0', className)}>
      <div style={{ height }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 4, left: -16 }} barCategoryGap="18%">
            <CartesianGrid vertical={false} stroke={colors.line} strokeDasharray="0" />
            <XAxis
              dataKey="short"
              tickLine={false}
              axisLine={{ stroke: colors.line }}
              tick={{ fill: colors['ink-subtle'], fontSize: 11 }}
              interval={0}
              height={22}
            />
            <YAxis
              allowDecimals={false}
              domain={[0, top]}
              ticks={ticks}
              tickLine={false}
              axisLine={false}
              tick={{ fill: colors['ink-subtle'], fontSize: 11 }}
              width={40}
            />
            <Tooltip cursor={{ fill: colors['surface-hover'] }} content={<ChartTip unit={unit} colors={colors} />} isAnimationActive={false} />
            <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive animationDuration={500}>
              {data.map((d) => (
                <Cell key={d.label} fill={colors[d.tone ?? 'action']} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {xLabel ? <figcaption className="mt-1 text-center text-xs text-ink-subtle">{xLabel}</figcaption> : null}
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">{xLabel ?? 'Range'}</th>
            <th scope="col">{yLabel}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
