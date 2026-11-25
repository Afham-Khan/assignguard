import { Award, MessageSquareText } from 'lucide-react'
import { formatDateTime, formatPercent, formatScore } from '@/core/format'
import { Card, CardHeader, Markdown, ProgressBar, ScoreRing } from '@/shared/ui'

/** A ring for a grade (always in the action colour — a grade is not a warning). */
function GradeRing({ percent, size = 96, stroke = 8 }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(100, Number(percent) || 0))
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" className="stroke-surface-hover" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          className="stroke-action transition-[stroke-dashoffset] duration-700 ease-out"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (p / 100) * c}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-xl font-semibold tabular-nums text-ink">{formatPercent(p, 0)}</span>
    </span>
  )
}

/** Released grade: final score, how the late penalty was applied, rubric breakdown, feedback, own similarity. */
export function GradeSection({ assignment: a, submission: s }) {
  const g = s?.grade
  if (!s?.is_released || !g || g.final_score === null || g.final_score === undefined) return null
  const max = Number(a.max_points) || 0
  const percent = max > 0 ? (g.final_score / max) * 100 : 0
  const penalty = Number(g.penalty) || 0
  const scores = new Map((s.rubric_scores ?? []).map((r) => [r.criterion_id, r]))
  const sim = s.similarity
  const showSim = sim && sim.score !== null && sim.score !== undefined

  return (
    <Card className="animate-rise-in">
      <CardHeader title="Your grade" icon={Award} description={g.released_at ? `Released ${formatDateTime(g.released_at)}` : undefined} />
      <div className="flex flex-col gap-5 px-5 py-5 sm:flex-row sm:items-center">
        <GradeRing percent={percent} />
        <div className="min-w-0 flex-1">
          <p className="font-display text-3xl font-semibold tabular-nums text-ink">
            {formatScore(g.final_score)}
            <span className="text-lg text-ink-subtle"> / {formatScore(max)}</span>
          </p>
          {penalty > 0 ? (
            <div className="mt-2 rounded-lg bg-warning-soft px-3.5 py-2.5 text-13">
              <p className="font-medium text-warning">Late penalty −{formatScore(penalty)}</p>
              <p className="mt-0.5 text-ink-muted">
                {a.rubric?.length ? 'Rubric score' : 'Score'} {formatScore(g.raw_score)} − {formatScore(penalty)} for {s.late_days} {s.late_days === 1 ? 'day' : 'days'} late at {formatPercent(a.late_penalty_per_day)} per day = {formatScore(g.final_score)}.
              </p>
            </div>
          ) : (
            <p className="mt-1 text-13 text-ink-muted">{s.is_late ? 'Submitted late, no penalty applied.' : 'Submitted on time, no penalty.'}</p>
          )}
        </div>
        {showSim ? (
          <div className="border-line sm:border-l sm:pl-5">
            <ScoreRing score={sim.score} label="Similarity" size={56} />
            <p className="mt-1.5 max-w-[200px] text-xs text-ink-subtle">Overlap with other work. A high score is a prompt to review, not a verdict.</p>
          </div>
        ) : null}
      </div>

      {a.rubric?.length ? (
        <div className="border-t border-line">
          <h3 className="px-5 pb-1 pt-4 text-13 font-semibold text-ink">Rubric breakdown</h3>
          <ul className="divide-y divide-line">
            {a.rubric.map((c) => {
              const sc = scores.get(c.id)
              return (
                <li key={c.id} className="px-5 py-3.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-sm font-medium text-ink">{c.title}</span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                      {sc ? formatScore(sc.points) : '—'}
                      <span className="font-normal text-ink-subtle"> / {formatScore(c.max_points)}</span>
                    </span>
                  </div>
                  <ProgressBar value={sc ? Number(sc.points) : 0} max={Math.max(Number(c.max_points), 0.01)} size="sm" className="mt-2" />
                  {sc?.comment ? <p className="mt-2 text-13 text-ink-muted">{sc.comment}</p> : null}
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {g.feedback?.trim() ? (
        <div className="border-t border-line px-5 py-4">
          <h3 className="mb-2 flex items-center gap-2 text-13 font-semibold text-ink">
            <MessageSquareText className="size-4 text-ink-subtle" aria-hidden="true" /> Feedback
          </h3>
          <Markdown source={g.feedback} />
        </div>
      ) : null}
    </Card>
  )
}
