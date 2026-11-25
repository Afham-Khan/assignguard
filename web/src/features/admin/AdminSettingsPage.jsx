import { Building2, Check, FileUp, Info, ShieldCheck, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/core/query'
import { PageContainer } from '@/shared/layout/PageContainer'
import { cn } from '@/shared/lib/cn'
import { useUnsavedChanges } from '@/shared/lib/useUnsavedChanges'
import { Alert, Button, Card, ErrorState, Field, Input, NumberStepper, PageHeader, Reveal, Skeleton, SkeletonText, Switch } from '@/shared/ui'
import { useAdminSettings, useUpdateSettings } from './hooks/useAdmin'

const DOCUMENTS = ['pdf', 'docx', 'txt', 'md']
const KEYS = ['institution_name', 'default_allowed_extensions', 'max_upload_mb', 'default_max_file_mb', 'default_similarity_threshold', 'ai_enabled']
const MAX_UPLOAD_MB = 25

const same = (a, b) => (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x) => b.includes(x)) : a === b)

function Section({ icon: Icon, title, description, children, delay }) {
  return (
    <Reveal delay={delay} className="grid gap-4 border-b border-line py-8 first:pt-0 last:border-b-0 lg:grid-cols-[280px_1fr] lg:gap-10">
      <div>
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
          <Icon className="size-[18px] text-ink-subtle" aria-hidden="true" />
          {title}
        </h2>
        <p className="mt-1 text-13 text-ink-muted">{description}</p>
      </div>
      <Card padded className="flex min-w-0 flex-col gap-5">
        {children}
      </Card>
    </Reveal>
  )
}

function ExtensionChips({ supported, value, onChange, error }) {
  const groups = [
    { label: 'Documents', items: supported.filter((e) => DOCUMENTS.includes(e)) },
    { label: 'Source code', items: supported.filter((e) => !DOCUMENTS.includes(e)) },
  ]
  const toggle = (ext) => onChange(value.includes(ext) ? value.filter((e) => e !== ext) : [...value, ext])
  return (
    <Field id="exts" label="Allowed file types" hint={`${value.length} selected. Teachers can narrow this per assignment.`} error={error}>
      <div className="flex flex-col gap-3">
        {groups.map((g) =>
          g.items.length ? (
            <div key={g.label} role="group" aria-label={g.label}>
              <p className="mb-1.5 text-xs font-medium text-ink-subtle">{g.label}</p>
              <div className="flex flex-wrap gap-1.5">
                {g.items.map((ext) => {
                  const on = value.includes(ext)
                  return (
                    <button
                      key={ext}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(ext)}
                      className={cn(
                        'inline-flex h-8 items-center gap-1 rounded-md border px-2.5 font-mono text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action coarse:h-11 coarse:px-3.5',
                        on ? 'border-action-line bg-action-soft text-action' : 'border-line-strong bg-surface text-ink-muted hover:border-ink-subtle hover:text-ink',
                      )}
                    >
                      {on ? <Check className="size-3.5" aria-hidden="true" /> : null}.{ext}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null,
        )}
      </div>
    </Field>
  )
}

function ThresholdBands({ threshold }) {
  const bands = [
    { label: 'Low', range: '0–24%', width: 25, cls: 'bg-success', text: 'text-success' },
    { label: 'Watch', range: `25–${threshold - 1}%`, width: Math.max(0, threshold - 25), cls: 'bg-warning', text: 'text-warning' },
    { label: 'Flagged', range: `${threshold}–100%`, width: 100 - threshold, cls: 'bg-danger', text: 'text-danger' },
  ].filter((b) => b.width > 0)
  return (
    <div>
      <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {bands.map((b) => (
          <span key={b.label} className={cn('h-full transition-[width] duration-220 ease-out', b.cls)} style={{ width: `${b.width}%` }} />
        ))}
      </div>
      <ul className="mt-2 grid grid-cols-3 gap-2 text-xs">
        {bands.map((b) => (
          <li key={b.label}>
            <span className={cn('font-semibold', b.text)}>{b.label}</span> <span className="tabular-nums text-ink-subtle">{b.range}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-8">
      {[0, 1, 2].map((i) => (
        <div key={i} className="grid gap-4 lg:grid-cols-[280px_1fr] lg:gap-10">
          <div>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="mt-2 h-3.5 w-56" />
          </div>
          <Card padded>
            <SkeletonText lines={3} />
          </Card>
        </div>
      ))}
    </div>
  )
}

function SettingsForm({ initial, supported }) {
  const [draft, setDraft] = useState(initial)
  const [errors, setErrors] = useState({})
  const save = useUpdateSettings()
  const changed = useMemo(() => KEYS.filter((k) => !same(draft[k], initial[k])), [draft, initial])
  const dirty = changed.length > 0
  const guard = useUnsavedChanges(dirty && !save.isPending)
  const set = (key, value) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const localErrors = {
    institution_name: draft.institution_name.trim().length < 2 ? 'Enter at least 2 characters.' : undefined,
    default_allowed_extensions: draft.default_allowed_extensions.length ? undefined : 'Keep at least one file type.',
    default_max_file_mb: Number(draft.default_max_file_mb) > Number(draft.max_upload_mb) ? 'Keep it at or below the maximum upload size.' : undefined,
  }
  const shown = (k) => errors[k] ?? (changed.includes(k) ? localErrors[k] : undefined)
  const blocked = Object.values(localErrors).some(Boolean)

  const submit = async () => {
    if (blocked) return
    const body = Object.fromEntries(changed.map((k) => [k, k === 'institution_name' ? draft[k].trim() : draft[k]]))
    try {
      await save.mutateAsync(body)
      setErrors({})
      toast.success('Settings saved', { description: `${changed.length} ${changed.length === 1 ? 'change applies' : 'changes apply'} to new assignments and uploads from now on.` })
    } catch (err) {
      if (err.errors) {
        const mapped = {}
        Object.entries(err.errors).forEach(([k, v]) => (mapped[k.split('.')[0]] ??= Array.isArray(v) ? v[0] : String(v)))
        setErrors(mapped)
      }
      toast.error("Couldn't save settings", { description: err.message })
    }
  }

  return (
    <>
      <div className="pb-24">
        <Section icon={Building2} title="Institution" description="Your institution's name as AssignGuard should show it." delay={0.02}>
          <Input label="Institution name" value={draft.institution_name} onChange={(e) => set('institution_name', e.target.value)} error={shown('institution_name')} maxLength={120} required />
        </Section>

        <Section icon={FileUp} title="Submission defaults" description="Starting values for new assignments. Teachers can tighten them per assignment; existing assignments keep their own rules." delay={0.05}>
          <ExtensionChips supported={supported} value={draft.default_allowed_extensions} onChange={(v) => set('default_allowed_extensions', v)} error={shown('default_allowed_extensions')} />
          <div className="grid gap-5 sm:grid-cols-2">
            <NumberStepper
              label="Maximum upload size"
              hint={`The site-wide ceiling per file (1–${MAX_UPLOAD_MB} MB). No assignment can allow more.`}
              min={1}
              max={MAX_UPLOAD_MB}
              value={draft.max_upload_mb}
              onChange={(v) => {
                set('max_upload_mb', v)
                if (Number(draft.default_max_file_mb) > Number(v)) set('default_max_file_mb', v)
              }}
              suffix="MB"
              error={shown('max_upload_mb')}
            />
            <NumberStepper
              label="Default file size"
              hint="What new assignments start with. Teachers can change it, up to the maximum."
              min={1}
              max={Number(draft.max_upload_mb) || MAX_UPLOAD_MB}
              value={draft.default_max_file_mb}
              onChange={(v) => set('default_max_file_mb', v)}
              suffix="MB"
              error={shown('default_max_file_mb')}
            />
          </div>
        </Section>

        <Section icon={ShieldCheck} title="Integrity" description="When a submission counts as flagged. A flag asks a teacher to compare the work — it is never a verdict." delay={0.08}>
          <NumberStepper
            label="Default similarity threshold"
            hint="Between 10 and 95%. Submissions at or above it are flagged for review."
            min={10}
            max={95}
            step={5}
            value={draft.default_similarity_threshold}
            onChange={(v) => set('default_similarity_threshold', v)}
            suffix="%"
            error={shown('default_similarity_threshold')}
            className="max-w-xs"
          />
          <ThresholdBands threshold={draft.default_similarity_threshold} />
        </Section>

        <Section icon={Sparkles} title="AI assistance" description="Optional helpers for teachers. A teacher always reviews and approves the result." delay={0.11}>
          <Switch
            label="Use Gemini for feedback and rubric drafts"
            description="When off, drafts come from the built-in rule-based helper and nothing is sent to Gemini."
            checked={draft.ai_enabled}
            onCheckedChange={(v) => set('ai_enabled', v)}
          />
          <Alert tone="neutral" icon={Info}>
            Gemini drafts feedback only when an API key is configured on the server; otherwise rule-based drafts are used.
          </Alert>
        </Section>
      </div>

      <div
        className={cn(
          'sticky-safe bottom-0 z-20 -mx-4 border-t border-line bg-surface px-4 py-3 pb-safe shadow-raised transition-[opacity,transform] duration-220 ease-out sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8',
          dirty ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0',
        )}
        aria-hidden={!dirty}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink" role="status">
            <span className="font-medium">
              {changed.length} unsaved {changed.length === 1 ? 'change' : 'changes'}
            </span>
            <span className="hidden text-ink-muted sm:inline"> · applies to new assignments and uploads</span>
          </p>
          <div className="flex flex-1 items-center justify-end gap-2 sm:flex-none">
            <Button
              variant="ghost"
              disabled={!dirty || save.isPending}
              tabIndex={dirty ? undefined : -1}
              onClick={() => {
                setDraft(initial)
                setErrors({})
              }}
            >
              Discard
            </Button>
            <Button onClick={submit} loading={save.isPending} disabled={!dirty || blocked} tabIndex={dirty ? undefined : -1}>
              Save changes
            </Button>
          </div>
        </div>
      </div>
      {guard.dialog}
    </>
  )
}

export default function AdminSettingsPage() {
  const q = useAdminSettings()
  const values = q.data?.values
  return (
    <PageContainer width="lg">
      <PageHeader title="Settings" subtitle="Platform-wide defaults for uploads, similarity and AI. Changes are recorded in the audit log." />
      {q.isPending ? (
        <SettingsSkeleton />
      ) : q.isError ? (
        <Card>
          <ErrorState description={errorMessage(q.error)} onRetry={q.refetch} retrying={q.isFetching} />
        </Card>
      ) : (
        // Re-mount the form when the saved values change, so "dirty" always compares against what the server has.
        <SettingsForm key={JSON.stringify(values)} initial={values} supported={q.data.supported_extensions ?? []} />
      )}
    </PageContainer>
  )
}
