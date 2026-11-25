import { useMutation } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, ListChecks, Lock, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useFieldArray, useWatch } from 'react-hook-form'
import { formatScore } from '@/core/format'
import { AiExpectedBadge, AiFallbackNote, AiSourceBadge } from '@/features/ai/AiSource'
import { Alert, Button, EmptyState, IconButton, Input, NumberStepper, SheetActions, SideSheet, Skeleton, Tooltip } from '@/shared/ui'
import { teacherAssignmentApi } from '../hooks/useTeacherAssignment'
import { EditorSection } from './Sections'

const newKey = () => `n${Math.random().toString(36).slice(2, 9)}`

function SuggestSheet({ open, onOpenChange, assignmentId, hasRows, onApply }) {
  const [count, setCount] = useState(4)
  const suggest = useMutation({ mutationFn: () => teacherAssignmentApi.suggestRubric(assignmentId, count) })
  const result = suggest.data
  const total = (result?.criteria ?? []).reduce((s, c) => s + Number(c.max_points || 0), 0)

  return (
    <SideSheet
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) suggest.reset()
      }}
      icon={Sparkles}
      title="Suggest rubric criteria"
      description="Built from the saved title and instructions. Nothing changes until you choose."
      size="lg"
      footer={
        result ? (
          <SheetActions
            start={
              <Button variant="ghost" onClick={() => suggest.mutate()} loading={suggest.isPending}>
                Try again
              </Button>
            }
          >
            {hasRows ? (
              <Button variant="secondary" onClick={() => onApply(result.criteria, 'append')}>
                Add to rubric
              </Button>
            ) : null}
            <Button onClick={() => onApply(result.criteria, 'replace')}>{hasRows ? 'Replace rubric' : 'Use these criteria'}</Button>
          </SheetActions>
        ) : (
          <SheetActions>
            <Button icon={Sparkles} loading={suggest.isPending} onClick={() => suggest.mutate()}>
              Suggest criteria
            </Button>
          </SheetActions>
        )
      }
    >
      <div className="space-y-5">
        <NumberStepper label="How many criteria" min={2} max={8} value={count} onChange={setCount} />
        {suggest.isError ? <Alert tone="danger" title="Couldn't get suggestions">{suggest.error.message}</Alert> : null}
        {suggest.isPending && !result ? (
          <div className="space-y-3" aria-busy="true">
            {Array.from({ length: count }, (_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : result ? (
          <div className="space-y-3 animate-rise-in">
            <div className="flex flex-wrap items-center gap-2">
              <AiSourceBadge source={result.source} />
              <span className="text-13 text-ink-muted">
                {result.criteria.length} criteria · {formatScore(total)} points
              </span>
            </div>
            <AiFallbackNote source={result.source} reason={result.fallback_reason} />
            <ol className="divide-y divide-line overflow-hidden rounded-lg border border-line">
              {result.criteria.map((c, i) => (
                <li key={i} className="flex items-start gap-3 px-4 py-3">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded bg-surface-hover text-2xs font-semibold text-ink-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">{c.title}</span>
                    {c.description ? <span className="mt-0.5 block text-13 text-ink-muted">{c.description}</span> : null}
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{formatScore(c.max_points)}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="text-sm text-ink-muted">AssignGuard asks Gemini for criteria that fit this brief. Without an API key it uses a sensible template you can edit.</p>
        )}
      </div>
    </SideSheet>
  )
}

/** Editable criteria (title, description, points); total = max points. Locked once grading has started. */
export function RubricSection({ form, assignmentId, locked }) {
  const { control, register, formState } = form
  const e = formState.errors
  const { fields, append, remove, move, replace } = useFieldArray({ control, name: 'rubric', keyName: 'key' })
  const rows = useWatch({ control, name: 'rubric' }) ?? []
  const total = rows.reduce((s, r) => s + (Number(r.max_points) || 0), 0)
  const [sheet, setSheet] = useState(false)

  const apply = (criteria, mode) => {
    const mapped = criteria.map((c) => ({ cid: newKey(), title: c.title, description: c.description ?? '', max_points: Number(c.max_points) }))
    if (mode === 'replace') replace(mapped)
    else append(mapped)
    setSheet(false)
  }

  const suggestButton = (
    <Button size="sm" variant="soft" icon={Sparkles} disabled={locked || !assignmentId} onClick={() => setSheet(true)}>
      Suggest with AI
    </Button>
  )

  return (
    <EditorSection
      id="rubric"
      icon={ListChecks}
      title="Rubric"
      description={fields.length ? `${fields.length} ${fields.length === 1 ? 'criterion' : 'criteria'} · ${formatScore(total)} points in total` : 'Criteria make grading consistent. Without one you grade with a single score.'}
      actions={
        <span className="inline-flex items-center gap-2">
          {locked ? null : <AiExpectedBadge />}
          {assignmentId || locked ? suggestButton : <Tooltip content="Save the draft first: suggestions use the saved brief">{<span tabIndex={0}>{suggestButton}</span>}</Tooltip>}
        </span>
      }
    >
      {locked ? (
        <Alert tone="neutral" icon={Lock} title="Rubric locked">
          Grading has started, so the criteria and points can no longer change.
        </Alert>
      ) : null}
      {e.rubric?.message || e.rubric?.root?.message ? <p className="text-13 text-danger">{e.rubric.message ?? e.rubric.root.message}</p> : null}

      {fields.length === 0 ? (
        <div className="space-y-4">
          <Input
            label="Max points"
            type="number"
            inputMode="decimal"
            step="0.5"
            min={0}
            hint="Without a rubric you grade with one score out of this."
            error={e.max_points?.message}
            disabled={locked}
            className="max-w-[200px]"
            {...register('max_points', { valueAsNumber: true })}
          />
          {!locked ? (
            <EmptyState
              compact
              icon={ListChecks}
              title="No criteria yet"
              description={assignmentId ? 'Add criteria yourself, or let AI suggest a starting point from the brief.' : 'Add criteria yourself. AI suggestions are available after the first save.'}
              action={
                <Button size="sm" icon={Plus} variant="secondary" onClick={() => append({ cid: newKey(), title: '', description: '', max_points: 10 })}>
                  Add criterion
                </Button>
              }
              className="rounded-lg border border-dashed border-line-strong"
            />
          ) : null}
        </div>
      ) : (
        <>
          <ol className="space-y-3">
            {fields.map((f, i) => {
              const err = e.rubric?.[i]
              return (
                <li key={f.key} className="rounded-lg border border-line bg-surface-sunk p-3 sm:p-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-2 inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-surface text-xs font-semibold tabular-nums text-ink-muted ring-1 ring-line">{i + 1}</span>
                    <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
                      <Input aria-label={`Criterion ${i + 1} title`} placeholder="Criterion, e.g. API design" disabled={locked} error={err?.title?.message} {...register(`rubric.${i}.title`)} />
                      <Input
                        aria-label={`Criterion ${i + 1} points`}
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min={0}
                        disabled={locked}
                        error={err?.max_points?.message}
                        trailing={<span className="pr-2.5 text-13 text-ink-subtle">pts</span>}
                        {...register(`rubric.${i}.max_points`, { valueAsNumber: true })}
                      />
                      <Input aria-label={`Criterion ${i + 1} description`} placeholder="What earns full marks (optional)" disabled={locked} error={err?.description?.message} containerClassName="sm:col-span-2" {...register(`rubric.${i}.description`)} />
                    </div>
                    {!locked ? (
                      <div className="flex shrink-0 flex-col gap-0.5">
                        <IconButton icon={ArrowUp} label="Move up" size="sm" disabled={i === 0} onClick={() => move(i, i - 1)} />
                        <IconButton icon={ArrowDown} label="Move down" size="sm" disabled={i === fields.length - 1} onClick={() => move(i, i + 1)} />
                        <IconButton icon={Trash2} label="Remove criterion" size="sm" className="hover:text-danger" onClick={() => remove(i)} />
                      </div>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ol>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            {!locked ? (
              <Button size="sm" icon={Plus} variant="secondary" disabled={fields.length >= 20} onClick={() => append({ cid: newKey(), title: '', description: '', max_points: 10 })}>
                Add criterion
              </Button>
            ) : (
              <span />
            )}
            <p className="text-sm text-ink-muted">
              Total <span className="ml-1 font-display text-lg font-semibold tabular-nums text-ink">{formatScore(total)}</span> points
            </p>
          </div>
        </>
      )}
      {assignmentId ? <SuggestSheet open={sheet} onOpenChange={setSheet} assignmentId={assignmentId} hasRows={fields.length > 0} onApply={apply} /> : null}
    </EditorSection>
  )
}
