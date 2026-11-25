import { Eye, MessageSquarePlus, PenLine, Save, Send, Sparkles, X } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { formatPercent, formatScore } from '@/core/format'
import { AiExpectedBadge, AiFallbackNote, AiSourceBadge } from '@/features/ai/AiSource'
import { cn } from '@/shared/lib/cn'
import { Alert, Button, Card, CardBody, CardHeader, Input, Kbd, Markdown, SegmentedControl, Textarea } from '@/shared/ui'
import { useFeedbackDraft } from '../hooks/useGrading'

const n = (v) => (v === '' || v === null || v === undefined ? null : Number(v))

/** penalty = min(raw, raw × late_days × rate / 100); final = raw − penalty (same as GradingService). */
export const latePenalty = (raw, lateDays, rate) => {
  if (raw === null || !Number.isFinite(raw)) return { penalty: null, final: null }
  const penalty = Math.round(Math.min(raw, (raw * (lateDays || 0) * (Number(rate) || 0)) / 100) * 100) / 100
  return { penalty, final: Math.round((raw - penalty) * 100) / 100 }
}

function CriterionRow({ c, index, value, onChange, error }) {
  const id = useId()
  const [showComment, setShowComment] = useState(Boolean(value.comment))
  const pts = n(value.points)
  const over = pts !== null && pts > Number(c.max_points)
  return (
    <li className="px-5 py-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded bg-surface-hover text-2xs font-semibold tabular-nums text-ink-muted">{index + 1}</span>
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="block text-sm font-medium text-ink">
            {c.title}
          </label>
          {c.description ? <p className="mt-0.5 text-13 text-ink-muted">{c.description}</p> : null}
        </div>
        <div className="w-[118px] shrink-0">
          <Input
            id={id}
            type="number"
            inputMode="decimal"
            step="0.5"
            min={0}
            max={c.max_points}
            value={value.points}
            placeholder="—"
            onChange={(e) => onChange({ ...value, points: e.target.value })}
            error={error || (over ? `Max ${formatScore(c.max_points)}` : undefined)}
            className="text-right tabular-nums"
            trailing={<span className="pr-2 text-13 tabular-nums text-ink-subtle">/ {formatScore(c.max_points)}</span>}
            containerClassName="[&_input]:pr-14"
          />
        </div>
      </div>
      <div className="mt-2 pl-8">
        {showComment ? (
          <Textarea aria-label={`Comment on ${c.title}`} rows={2} value={value.comment} onChange={(e) => onChange({ ...value, comment: e.target.value })} placeholder="Comment for the student (optional)" maxLength={2000} />
        ) : (
          <button type="button" onClick={() => setShowComment(true)} className="inline-flex min-h-8 items-center gap-1.5 rounded-md text-13 font-medium text-ink-muted hover:text-action coarse:min-h-11">
            <MessageSquarePlus className="size-4" aria-hidden="true" /> Add comment
          </button>
        )}
      </div>
    </li>
  )
}

/**
 * Right side of grading. Controlled by the page (state + dirty + save live there so J/K and Ctrl+S work).
 * state: { scores: { [criterionId]: { points, comment } }, raw, feedback, source }
 */
export function GradingPanel({ submission: s, assignment: a, state, setState, errors, onSave, onRelease, saving, releasing, dirty }) {
  const rubric = a.rubric ?? []
  const draft = useFeedbackDraft(s.id)
  const [view, setView] = useState('write')
  const [preview, setPreview] = useState(null)

  const scored = rubric.length ? rubric.filter((c) => n(state.scores[c.id]?.points) !== null).length : n(state.raw) !== null ? 1 : 0
  const raw = rubric.length
    ? scored
      ? rubric.reduce((sum, c) => (n(state.scores[c.id]?.points) === null ? sum : sum + Number(state.scores[c.id].points)), 0)
      : null
    : n(state.raw)
  const complete = rubric.length ? scored === rubric.length : raw !== null
  const { penalty, final } = latePenalty(raw, s.late_days, a.late_penalty_per_day)
  const max = Number(a.max_points)
  const graded = s.grade?.graded_at
  const released = s.is_released

  const askDraft = () => {
    const body = rubric.length
      ? { scores: rubric.filter((c) => n(state.scores[c.id]?.points) !== null).map((c) => ({ criterion_id: c.id, points: Number(state.scores[c.id].points) })) }
      : raw !== null
        ? { raw_score: raw }
        : {}
    draft.mutate(body, {
      onSuccess: (d) => setPreview(d),
      onError: (e) => toast.error(e.message),
    })
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={rubric.length ? 'Rubric' : 'Score'} description={rubric.length ? `${scored} of ${rubric.length} criteria scored` : `Out of ${formatScore(max)} points`} />
        {errors.scores ? (
          <Alert tone="danger" className="mx-5 mt-4">
            {errors.scores}
          </Alert>
        ) : null}
        {rubric.length ? (
          <ol className="divide-y divide-line">
            {rubric.map((c, i) => (
              <CriterionRow
                key={c.id}
                c={c}
                index={i}
                value={state.scores[c.id] ?? { points: '', comment: '' }}
                error={errors[`scores.${c.id}`]}
                onChange={(v) => setState((st) => ({ ...st, scores: { ...st.scores, [c.id]: v } }))}
              />
            ))}
          </ol>
        ) : (
          <CardBody>
            <Input
              label="Raw score"
              type="number"
              inputMode="decimal"
              step="0.5"
              min={0}
              max={max}
              value={state.raw}
              onChange={(e) => setState((st) => ({ ...st, raw: e.target.value }))}
              error={errors.raw_score}
              trailing={<span className="pr-2.5 text-13 text-ink-subtle">/ {formatScore(max)}</span>}
              hint="No rubric on this assignment: one score for the whole submission."
              containerClassName="max-w-[240px]"
            />
          </CardBody>
        )}
        <dl className="grid grid-cols-3 border-t border-line bg-surface-sunk text-13">
          <div className="px-5 py-3">
            <dt className="text-ink-subtle">Raw</dt>
            <dd className="mt-0.5 font-display text-lg font-semibold tabular-nums text-ink">{raw === null ? '—' : formatScore(raw)}</dd>
          </div>
          <div className="border-l border-line px-4 py-3">
            <dt className="text-ink-subtle">Late penalty</dt>
            <dd className={cn('mt-0.5 font-display text-lg font-semibold tabular-nums', penalty ? 'text-warning' : 'text-ink')}>{penalty ? `−${formatScore(penalty)}` : '0'}</dd>
          </div>
          <div className="border-l border-line px-4 py-3">
            <dt className="text-ink-subtle">Final</dt>
            <dd className="mt-0.5 font-display text-lg font-semibold tabular-nums text-ink">
              {final === null ? '—' : formatScore(final)}
              <span className="text-13 font-medium text-ink-subtle"> / {formatScore(max)}</span>
            </dd>
          </div>
        </dl>
        {s.is_late ? (
          <p className="border-t border-line px-5 py-2.5 text-13 text-warning">
            Submitted {s.late_days} {s.late_days === 1 ? 'day' : 'days'} late · {formatPercent(a.late_penalty_per_day)} per day
            {raw !== null ? ` → −${formatScore(penalty)} of ${formatScore(raw)}` : ''}
          </p>
        ) : null}
      </Card>

      <Card>
        <CardHeader
          title="Feedback"
          actions={
            <SegmentedControl
              size="sm"
              aria-label="Feedback view"
              value={view}
              onValueChange={setView}
              options={[
                { value: 'write', label: 'Write', icon: PenLine },
                { value: 'preview', label: 'Preview', icon: Eye },
              ]}
            />
          }
        />
        <CardBody className="space-y-3">
          {view === 'write' ? (
            <Textarea
              aria-label="Feedback"
              rows={8}
              maxLength={10000}
              showCount
              value={state.feedback}
              onChange={(e) => setState((st) => ({ ...st, feedback: e.target.value }))}
              placeholder="What went well, what to improve. Markdown works."
              error={errors.feedback}
            />
          ) : (
            <div className="min-h-[180px] rounded-md border border-line bg-surface-sunk px-4 py-3">{state.feedback.trim() ? <Markdown source={state.feedback} /> : <p className="text-sm text-ink-subtle">Nothing written yet.</p>}</div>
          )}
          {preview ? (
            <div className="animate-rise-in rounded-lg border border-action-line bg-surface-sunk p-4">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Sparkles className="size-4 text-action" aria-hidden="true" />
                <span className="text-sm font-semibold text-ink">Suggested feedback</span>
                <AiSourceBadge source={preview.source} />
              </div>
              <AiFallbackNote source={preview.source} reason={preview.fallback_reason} />
              <div className="mt-3 max-h-[280px] overflow-y-auto rounded-md border border-line bg-surface px-3 py-2">
                <Markdown source={preview.draft} />
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <Button size="sm" variant="ghost" icon={X} onClick={() => setPreview(null)}>
                  Discard
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setState((st) => ({ ...st, feedback: preview.draft, source: preview.source }))
                    setPreview(null)
                    setView('write')
                  }}
                >
                  {state.feedback.trim() ? 'Replace with draft' : 'Use draft'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-13 text-ink-subtle">{state.source !== 'manual' ? `Started from a ${state.source === 'gemini' ? 'Gemini' : 'template'} draft.` : 'AI uses the scores entered so far.'}</p>
              <span className="inline-flex items-center gap-2">
                <AiExpectedBadge />
                <Button size="sm" variant="soft" icon={Sparkles} loading={draft.isPending} onClick={askDraft}>
                  Draft feedback with AI
                </Button>
              </span>
            </div>
          )}
        </CardBody>
      </Card>

      <div className="sticky-safe bottom-3 z-20 pb-safe">
        <div className="space-y-2 rounded-xl border border-line bg-surface px-4 py-3 shadow-raised">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-13 text-ink-muted" aria-live="polite">
            <span aria-hidden="true" className={cn('size-2 rounded-full', dirty ? 'bg-warning' : graded ? 'bg-success' : 'bg-line-strong')} />
            {dirty ? 'Unsaved changes' : released ? 'Saved and released' : graded ? 'Saved, not released' : 'Not graded yet'}
            <span className="ml-auto hidden items-center gap-1 text-ink-subtle sm:inline-flex">
              <Kbd>Ctrl</Kbd>
              <Kbd>S</Kbd> save
            </span>
          </p>
          <div className="flex flex-wrap gap-2 [&>*]:flex-1">
            <Button variant="secondary" icon={Save} loading={saving === 'save'} disabled={Boolean(saving) || releasing || !complete} onClick={() => onSave(false)}>
              Save
            </Button>
            {released ? null : dirty || !graded ? (
              <Button icon={Send} loading={saving === 'release'} disabled={Boolean(saving) || releasing || !complete} onClick={() => onSave(true)}>
                Save & release
              </Button>
            ) : (
              <Button icon={Send} loading={releasing} disabled={Boolean(saving)} onClick={onRelease}>
                Release
              </Button>
            )}
          </div>
          {!complete ? <p className="text-xs text-ink-subtle">{rubric.length ? 'Score every criterion to save.' : 'Enter a score to save.'}</p> : released && dirty ? <p className="text-xs text-warning">This grade is already released. Saving updates it and notifies the student.</p> : null}
        </div>
      </div>
    </div>
  )
}
