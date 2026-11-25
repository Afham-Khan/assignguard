import { CalendarClock, Download, FileText, Files, ListChecks, ScrollText, TextQuote } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { formatDateTime, formatFileSize, formatScore, toDate } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { downloadFile } from '@/shared/lib/download'
import { useNow } from '@/shared/lib/useNow'
import { Button, Card, CardBody, CardHeader, CopyButton, EmptyState, Markdown, StatusPill } from '@/shared/ui'

const extOf = (name = '') => (name.includes('.') ? name.split('.').pop().toUpperCase() : 'FILE')

/** "3d 4h 12m" / "4h 05m" / "12m 30s" */
const countdown = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n) => String(n).padStart(2, '0')
  if (d) return `${d}d ${h}h ${pad(m)}m`
  if (h) return `${h}h ${pad(m)}m`
  return `${m}m ${pad(s % 60)}s`
}

/** The deadline, counted down live; knows about the late window and whether the student already handed in. */
export function DueCard({ assignment: a, submitted }) {
  const due = toDate(a.due_at)
  const closes = toDate(a.closes_at ?? a.due_at)
  const [fast, setFast] = useState(false)
  const now = useNow(fast ? 1000 : 30_000)
  const soon = Boolean(due && Math.abs(due.getTime() - now.getTime()) < 3_600_000)
  if (soon !== fast) setFast(soon)
  const toDue = due ? due.getTime() - now.getTime() : null
  const toClose = closes ? closes.getTime() - now.getTime() : null

  let tone = 'neutral'
  let big = 'No due date'
  let caption = null
  if (due && toDue > 0) {
    big = countdown(toDue)
    caption = 'left until the deadline'
    tone = toDue < 86_400_000 ? 'warning' : 'action'
  } else if (due && a.is_open && toClose > 0) {
    big = countdown(toClose)
    caption = 'left in the late window'
    tone = 'warning'
  } else if (due) {
    big = 'Closed'
    caption = `Submissions closed ${formatDateTime(closes)}`
    tone = 'neutral'
  }

  const toneText = { action: 'text-ink', warning: 'text-warning', neutral: 'text-ink-muted' }[tone]

  return (
    <Card>
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <p className="flex items-center gap-2 text-13 font-medium text-ink-muted">
          <CalendarClock className="size-4 text-ink-subtle" aria-hidden="true" /> Due {formatDateTime(a.due_at)}
        </p>
        {submitted ? (
          <StatusPill tone="success" size="sm">
            Handed in
          </StatusPill>
        ) : due && toDue <= 0 && a.is_open ? (
          <StatusPill tone="warning" size="sm">
            Past due
          </StatusPill>
        ) : null}
      </div>
      <div className="px-5 pb-4 pt-2" aria-live="off">
        <p className={cn('font-display text-[28px] font-semibold leading-9 tracking-[-0.02em] tabular-nums', toneText)}>{big}</p>
        {caption ? <p className="text-13 text-ink-subtle">{caption}</p> : null}
        {a.late_until && due && toDue > 0 ? <p className="mt-2 text-13 text-ink-muted">Late window until {formatDateTime(a.late_until)}.</p> : null}
      </div>
    </Card>
  )
}

export function InstructionsCard({ assignment: a }) {
  return (
    <Card>
      <CardHeader title="Instructions" icon={ScrollText} />
      <CardBody className="py-5">
        {a.instructions?.trim() ? (
          <Markdown source={a.instructions} />
        ) : (
          <p className="text-sm text-ink-muted">Your teacher did not add written instructions. Check the attached files, or ask in class.</p>
        )}
      </CardBody>
    </Card>
  )
}

export function StarterCard({ text }) {
  if (!text?.trim()) return null
  return (
    <Card>
      <CardHeader
        title="Starter text"
        icon={TextQuote}
        description="Given by your teacher. It is left out of similarity checks, so reusing it never counts as copying."
        actions={<CopyButton value={text} label="Copy starter text" />}
      />
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words bg-surface-sunk px-5 py-4 font-mono text-13 leading-relaxed text-ink">{text}</pre>
    </Card>
  )
}

export function FilesCard({ files }) {
  const [busy, setBusy] = useState(null)
  if (!files?.length) return null
  const get = async (f) => {
    setBusy(f.id)
    const res = await downloadFile({ url: `/assignment-files/${f.id}/download`, fallbackName: f.original_name })
    setBusy(null)
    if (!res.ok) toast.error(res.message)
  }
  return (
    <Card>
      <CardHeader title="Files from your teacher" icon={Files} description={`${files.length} ${files.length === 1 ? 'file' : 'files'}`} />
      <ul className="divide-y divide-line">
        {files.map((f) => (
          <li key={f.id} className="flex items-center gap-3 px-5 py-3">
            <span className="inline-flex h-9 w-11 shrink-0 items-center justify-center rounded-md bg-surface-hover font-mono text-2xs font-semibold text-ink-muted ring-1 ring-inset ring-line">{extOf(f.original_name)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink">{f.original_name}</span>
              <span className="block text-xs text-ink-subtle">{formatFileSize(f.size)}</span>
            </span>
            <Button variant="secondary" size="sm" icon={Download} loading={busy === f.id} onClick={() => get(f)}>
              <span className="max-sm:sr-only">Download</span>
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function RubricCard({ rubric, maxPoints }) {
  const total = rubric?.reduce((s, c) => s + Number(c.max_points || 0), 0) ?? 0
  return (
    <Card>
      <CardHeader title="Rubric" icon={ListChecks} description={rubric?.length ? `${rubric.length} criteria · ${formatScore(total || maxPoints)} points` : `${formatScore(maxPoints)} points`} />
      {rubric?.length ? (
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">Rubric criteria and points</caption>
            <thead>
              <tr className="text-left text-xs font-medium text-ink-muted">
                <th scope="col" className="border-b border-line bg-surface-sunk px-5 py-2.5">
                  Criterion
                </th>
                <th scope="col" className="w-24 border-b border-line bg-surface-sunk px-5 py-2.5 text-right">
                  Points
                </th>
              </tr>
            </thead>
            <tbody>
              {rubric.map((c) => (
                <tr key={c.id}>
                  <td className="border-b border-line px-5 py-3 align-top">
                    <p className="font-medium text-ink">{c.title}</p>
                    {c.description ? <p className="mt-0.5 text-13 text-ink-muted">{c.description}</p> : null}
                  </td>
                  <td className="border-b border-line px-5 py-3 text-right align-top font-semibold tabular-nums text-ink">{formatScore(c.max_points)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="px-5 py-3 text-left text-13 font-medium text-ink-muted">
                  Total
                </th>
                <td className="px-5 py-3 text-right font-display font-semibold tabular-nums text-ink">{formatScore(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <EmptyState compact icon={FileText} tone="neutral" title="Marked as a whole" description={`No criteria were set. The assignment is graded out of ${formatScore(maxPoints)} points.`} />
      )}
    </Card>
  )
}
