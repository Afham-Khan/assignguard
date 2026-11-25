import { Code2, Eye, FileText, Lock, PenLine } from 'lucide-react'
import { useState } from 'react'
import { Controller, useWatch } from 'react-hook-form'
import { useAppConfig } from '@/core/appConfig'
import { formatPercent, formatShortDateTime, toDate } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { Card, CardBody, CardHeader, DateTimePicker, Field, Input, Markdown, NumberStepper, SegmentedControl, Switch, Textarea } from '@/shared/ui'
import { CODE_DEFAULTS, DOC_DEFAULTS, EXTENSION_GROUPS } from './schema'

export function EditorSection({ id, icon, title, description, actions, children }) {
  return (
    <Card id={id} className="scroll-mt-[calc(var(--topbar-h)+16px)]">
      <CardHeader title={title} description={description} icon={icon} actions={actions} />
      <CardBody className="space-y-5 py-5">{children}</CardBody>
    </Card>
  )
}

export function DetailsSection({ form, locked }) {
  const { register, control, formState } = form
  const e = formState.errors
  const [view, setView] = useState('write')
  const instructions = useWatch({ control, name: 'instructions' })
  return (
    <EditorSection id="details" icon={FileText} title="Details" description="What students see first: the title, the kind of work and the brief.">
      <Input label="Title" required placeholder="e.g. A3: Sanctum SPA Authentication" error={e.title?.message} {...register('title')} />
      <Field label="Kind" hint={locked ? 'Locked: students have already submitted.' : 'Code mode ignores comments and literals when comparing submissions.'}>
        <Controller
          control={control}
          name="kind"
          render={({ field }) => (
            <div className={cn(locked && 'pointer-events-none opacity-60')} aria-disabled={locked || undefined}>
              <SegmentedControl
                aria-label="Assignment kind"
                value={field.value}
                onValueChange={(v) => {
                  if (locked) return
                  field.onChange(v)
                  const exts = form.getValues('allowed_extensions')
                  const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x))
                  if (v === 'code' && same(exts, DOC_DEFAULTS)) form.setValue('allowed_extensions', CODE_DEFAULTS, { shouldDirty: true })
                  if (v === 'text' && same(exts, CODE_DEFAULTS)) form.setValue('allowed_extensions', DOC_DEFAULTS, { shouldDirty: true })
                }}
                options={[
                  { value: 'text', label: 'Text', icon: FileText },
                  { value: 'code', label: 'Code', icon: Code2 },
                ]}
              />
            </div>
          )}
        />
      </Field>
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label htmlFor="instructions" className="text-13 font-medium text-ink">
            Instructions
          </label>
          <SegmentedControl
            size="sm"
            aria-label="Instructions view"
            value={view}
            onValueChange={setView}
            options={[
              { value: 'write', label: 'Write', icon: PenLine },
              { value: 'preview', label: 'Preview', icon: Eye },
            ]}
          />
        </div>
        {view === 'write' ? (
          <Textarea
            id="instructions"
            rows={12}
            placeholder={'## Task\nDescribe what students should hand in.\n\n## Marking\n- What earns full marks'}
            hint="Markdown: # headings, - lists, **bold**, `code`, [links](https://…)."
            error={e.instructions?.message}
            className="font-mono text-13"
            {...register('instructions')}
          />
        ) : (
          <div className="min-h-[200px] rounded-md border border-line bg-surface-sunk px-4 py-3">
            {instructions?.trim() ? <Markdown source={instructions} /> : <p className="text-sm text-ink-subtle">Nothing to preview yet.</p>}
          </div>
        )}
      </div>
    </EditorSection>
  )
}

/** "Students see it when you publish. Due Tue 2 Dec, 23:59. Late until … with 10% off per day …" */
function PolicySummary({ control }) {
  const [publishAt, dueAt, lateUntil, penalty] = useWatch({ control, name: ['publish_at', 'due_at', 'late_until', 'late_penalty_per_day'] })
  const due = toDate(dueAt)
  const p = Number(penalty) || 0
  const lines = [
    toDate(publishAt) ? `Students see it from ${formatShortDateTime(publishAt)}.` : 'Students see it as soon as you publish.',
    due ? `Due ${formatShortDateTime(dueAt)}.` : 'No due date yet.',
    toDate(lateUntil)
      ? p > 0
        ? `Late work is accepted until ${formatShortDateTime(lateUntil)} and loses ${formatPercent(p)} of its score per started day late (never below 0).`
        : `Late work is accepted until ${formatShortDateTime(lateUntil)} without a penalty.`
      : 'Nothing is accepted after the due date.',
  ]
  const example = toDate(lateUntil) && p > 0 ? `Example: 80 points, 2 days late → 80 − 80 × 2 × ${p}% = ${Math.max(0, Math.round((80 - 80 * 2 * (p / 100)) * 100) / 100)} points.` : null
  return (
    <div className="rounded-lg border border-line bg-surface-sunk px-4 py-3 text-sm" aria-live="polite">
      <p className="mb-1 text-xs font-semibold uppercase tracking-[0.06em] text-ink-subtle">In plain words</p>
      <p className="text-ink">{lines.join(' ')}</p>
      {example ? <p className="mt-1 text-13 text-ink-muted">{example}</p> : null}
    </div>
  )
}

/** When this browser's timezone differs from the server's display timezone (emails, notifications), say so. */
function useTimezoneNote() {
  const tz = useAppConfig().config?.display_timezone
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (!tz || !local || tz === local) return null
  return `Times are in your timezone (${local}); emails show ${tz}.`
}

export function ScheduleSection({ form, icon }) {
  const { control, register, formState } = form
  const e = formState.errors
  const lateUntil = useWatch({ control, name: 'late_until' })
  const dueAt = useWatch({ control, name: 'due_at' })
  const tzNote = useTimezoneNote()
  return (
    <EditorSection
      id="schedule"
      icon={icon}
      title="Schedule"
      description={`When students can see it, when it is due and how late work is treated.${tzNote ? ` ${tzNote}` : ''}`}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={control}
          name="publish_at"
          render={({ field }) => (
            <DateTimePicker label="Publish at" hint="Optional. Leave empty to show it when you publish." placeholder="When you publish" clearable defaultTime="08:00" value={field.value} onChange={field.onChange} error={e.publish_at?.message} />
          )}
        />
        <Controller
          control={control}
          name="due_at"
          render={({ field }) => <DateTimePicker label="Due" required value={field.value} onChange={field.onChange} min={new Date()} error={e.due_at?.message} />}
        />
        <Controller
          control={control}
          name="late_until"
          render={({ field }) => (
            <DateTimePicker
              label="Accept late work until"
              hint="Optional. Leave empty for no late submissions."
              placeholder="No late submissions"
              clearable
              value={field.value}
              onChange={field.onChange}
              min={toDate(dueAt) ?? undefined}
              error={e.late_until?.message}
            />
          )}
        />
        <Input
          label="Late penalty per day"
          type="number"
          inputMode="decimal"
          step="0.5"
          min={0}
          max={100}
          disabled={!lateUntil}
          hint={lateUntil ? 'Percent of the score, per started day late.' : 'Set a late window first.'}
          error={e.late_penalty_per_day?.message}
          trailing={<span className="pr-2.5 text-13 text-ink-subtle">%</span>}
          {...register('late_penalty_per_day', { valueAsNumber: true })}
        />
      </div>
      <PolicySummary control={control} />
    </EditorSection>
  )
}

export function RulesSection({ form, icon, locked }) {
  const { control, register, formState } = form
  const e = formState.errors
  const siteMax = Number(useAppConfig().config?.max_upload_mb) || 50
  return (
    <EditorSection id="rules" icon={icon} title="Submission rules" description="Which files students may upload, how big, and how many times.">
      <Controller
        control={control}
        name="allowed_extensions"
        render={({ field }) => (
          <Field
            label="Allowed file types"
            error={e.allowed_extensions?.message}
            labelAside={locked ? <span className="inline-flex items-center gap-1 text-xs text-ink-subtle"><Lock className="size-3.5" aria-hidden="true" /> Locked after submissions</span> : null}
          >
            <div className="space-y-3">
              {EXTENSION_GROUPS.map((g) => (
                <div key={g.label}>
                  <p className="mb-1.5 text-xs font-medium text-ink-subtle">{g.label}</p>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${g.label} file types`}>
                    {g.items.map((ext) => {
                      const on = field.value.includes(ext)
                      return (
                        <button
                          key={ext}
                          type="button"
                          aria-pressed={on}
                          disabled={locked}
                          onClick={() => field.onChange(on ? field.value.filter((x) => x !== ext) : [...field.value, ext])}
                          className={cn(
                            'inline-flex h-8 items-center rounded-md border px-2.5 font-mono text-xs font-medium transition-colors duration-150 coarse:h-11 coarse:px-3.5',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60',
                            on ? 'border-action-line bg-action-soft text-action' : 'border-line-strong bg-surface text-ink-muted hover:bg-surface-hover hover:text-ink',
                          )}
                        >
                          .{ext}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Field>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Max file size"
          type="number"
          inputMode="numeric"
          min={1}
          max={siteMax}
          error={e.max_file_mb?.message}
          hint={`Per upload. The site limit is ${siteMax} MB.`}
          trailing={<span className="pr-2.5 text-13 text-ink-subtle">MB</span>}
          {...register('max_file_mb', { valueAsNumber: true })}
        />
        <Controller
          control={control}
          name="max_attempts"
          render={({ field }) => (
            <NumberStepper label="Attempts" hint="Each upload is a new version; the latest is graded." min={1} max={10} value={field.value} onChange={field.onChange} suffix={field.value === 1 ? 'attempt' : 'attempts'} error={e.max_attempts?.message} />
          )}
        />
      </div>
    </EditorSection>
  )
}

export function IntegritySection({ form, icon }) {
  const { control, register, formState, setValue } = form
  const e = formState.errors
  const [enabled, threshold] = useWatch({ control, name: ['similarity_enabled', 'similarity_threshold'] })
  const t = Number.isFinite(threshold) ? threshold : 40
  return (
    <EditorSection id="integrity" icon={icon} title="Integrity" description="Compare submissions with each other and with the course's reference documents.">
      <Controller
        control={control}
        name="similarity_enabled"
        render={({ field }) => <Switch label="Check similarity" description="Every new version is fingerprinted and compared inside this assignment." checked={field.value} onCheckedChange={field.onChange} />}
      />
      <div className={cn('space-y-5 transition-opacity duration-150', !enabled && 'pointer-events-none opacity-50')} aria-disabled={!enabled || undefined}>
        <Field id="threshold" label="Flag threshold" error={e.similarity_threshold?.message}>
          <div className="flex items-center gap-4">
            <input
              type="range"
              min={10}
              max={95}
              step={1}
              value={t}
              aria-label="Flag threshold"
              disabled={!enabled}
              onChange={(ev) => setValue('similarity_threshold', Number(ev.target.value), { shouldDirty: true, shouldValidate: true })}
              className="h-11 min-w-0 flex-1 cursor-pointer accent-[var(--action)]"
            />
            <Input
              id="threshold"
              aria-label="Threshold percent"
              type="number"
              inputMode="numeric"
              min={10}
              max={95}
              disabled={!enabled}
              containerClassName="w-24 shrink-0"
              trailing={<span className="pr-2.5 text-13 text-ink-subtle">%</span>}
              {...register('similarity_threshold', { valueAsNumber: true })}
            />
          </div>
        </Field>
        <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-line text-13">
          <div className="border-r border-line px-3 py-2.5">
            <p className="flex items-center gap-1.5 font-medium text-success">
              <span aria-hidden="true" className="size-2 rounded-full bg-success" /> Low
            </p>
            <p className="mt-0.5 tabular-nums text-ink-muted">below 25%</p>
          </div>
          <div className="border-r border-line px-3 py-2.5">
            <p className="flex items-center gap-1.5 font-medium text-warning">
              <span aria-hidden="true" className="size-2 rounded-full bg-warning" /> Watch
            </p>
            <p className="mt-0.5 tabular-nums text-ink-muted">{t > 25 ? `25 – ${t - 1}%` : '—'}</p>
          </div>
          <div className="px-3 py-2.5">
            <p className="flex items-center gap-1.5 font-medium text-danger">
              <span aria-hidden="true" className="size-2 rounded-full bg-danger" /> Flagged
            </p>
            <p className="mt-0.5 tabular-nums text-ink-muted">{t}% and above</p>
          </div>
        </div>
        <p className="-mt-2 text-13 text-ink-muted">Flagged pairs wait in your review queue. A score is a flag, not a verdict: you decide after reading the passages.</p>
        <Controller
          control={control}
          name="show_similarity_to_students"
          render={({ field }) => (
            <Switch label="Show students their own score" description="They see only their percentage, never who they matched." checked={field.value} onCheckedChange={field.onChange} disabled={!enabled} />
          )}
        />
        <Textarea
          label="Starter text"
          rows={5}
          className="font-mono text-13"
          placeholder="Paste the question or template students start from."
          hint="Excluded from matching: two students who both paste the question score 0 for that part. Re-check after changing it."
          error={e.starter_text?.message}
          {...register('starter_text')}
        />
      </div>
    </EditorSection>
  )
}
