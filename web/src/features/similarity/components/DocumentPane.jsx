import { BookMarked, ClipboardCheck } from 'lucide-react'
import { Fragment, forwardRef, memo, useMemo } from 'react'
import { Link } from 'react-router'
import { formatCount, formatSmartDate } from '@/core/format'
import { cn } from '@/shared/lib/cn'
import { Avatar, Badge, CopyButton, ScoreBadge } from '@/shared/ui'
import { buildSegments, highlightFor } from '../segments'

const KEEP = 160

/** The text with passage runs as <mark>s. Long unmatched runs collapse when `onlyMatches` is on. */
const DocText = memo(function DocText({ segments, side, onlyMatches, focused, mono }) {
  return (
    <div className={cn('whitespace-pre-wrap break-words px-5 py-4 text-ink [overflow-wrap:anywhere]', mono ? 'font-mono text-13 leading-6' : 'text-[15px] leading-7')}>
      {segments.map((s, i) => {
        if (s.passage === null) {
          if (onlyMatches && s.length > KEEP * 2 + 40) {
            const cps = Array.from(s.text)
            return (
              <span key={i} className="text-ink-muted">
                {i > 0 ? cps.slice(0, KEEP).join('') : ''}
                <span className="my-2 flex items-center gap-3 font-body text-xs font-medium not-italic text-ink-subtle" aria-label={`${formatCount(s.length - (i > 0 ? KEEP : 0) - (i < segments.length - 1 ? KEEP : 0))} unmatched characters hidden`}>
                  <span className="h-px flex-1 bg-line" />
                  {formatCount(s.length - (i > 0 ? KEEP : 0) - (i < segments.length - 1 ? KEEP : 0))} characters without matches
                  <span className="h-px flex-1 bg-line" />
                </span>
                {i < segments.length - 1 ? cps.slice(-KEEP).join('') : ''}
              </span>
            )
          }
          return <span key={i}>{s.text}</span>
        }
        // Line breaks stay outside the highlight, so blank lines between paragraphs do not show empty slivers.
        const parts = s.text.split(/(\n+)/).filter(Boolean)
        let firstMark = s.first
        return (
          <Fragment key={i}>
            {parts.map((part, j) => {
              if (part[0] === '\n') return <Fragment key={j}>{part}</Fragment>
              const id = firstMark ? `${side}-p-${s.passage}` : undefined
              firstMark = false
              return (
                <mark
                  key={j}
                  id={id}
                  data-p={s.passage}
                  title={`Passage #${s.passage + 1}`}
                  className={cn(
                    'rounded-[3px] px-px text-ink ring-offset-1 ring-offset-surface transition-shadow duration-700 [box-decoration-break:clone] [-webkit-box-decoration-break:clone]',
                    highlightFor(s.passage),
                    focused === s.passage ? 'ring-2 ring-action duration-150' : 'ring-0',
                  )}
                >
                  {part}
                </mark>
              )
            })}
          </Fragment>
        )
      })}
    </div>
  )
})

/** One side of the compare view: who/what it is, version + receipt, word count, then the highlighted text. */
export const DocumentPane = forwardRef(function DocumentPane({ doc, ranges, side, label, onlyMatches, focused, mono, threshold, onScroll, className }, ref) {
  const { segments } = useMemo(() => buildSegments(doc.text, ranges), [doc.text, ranges])
  const isRef = doc.type === 'reference'
  const name = isRef ? (doc.reference?.title ?? 'Reference document') : (doc.student?.name ?? 'Student')
  return (
    <section aria-label={`${label}: ${name}`} className={cn('flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card', className)}>
      <header className="flex items-start gap-3 border-b border-line px-4 py-3">
        {isRef ? (
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-info-soft text-info">
            <BookMarked className="size-4" aria-hidden="true" />
          </span>
        ) : (
          <Avatar name={name} size="md" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-2xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">{label}</span>
            {isRef ? <Badge size="sm" tone="info">Reference</Badge> : null}
          </div>
          <h2 className="truncate font-display text-base font-semibold text-ink">{name}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
            {doc.student?.student_no ? <span className="font-mono">{doc.student.student_no}</span> : null}
            {doc.version ? (
              <span>
                v{doc.version.version_no}
                {doc.version.is_current ? '' : ' (older)'} · {formatSmartDate(doc.version.submitted_at)}
              </span>
            ) : null}
            <span>{formatCount(doc.word_count)} words</span>
          </p>
          {doc.version?.receipt_code ? (
            <p className="mt-1 flex items-center gap-1 text-xs text-ink-subtle">
              Receipt <code className="font-mono text-ink-muted">{doc.version.receipt_code}</code>
              <CopyButton value={doc.version.receipt_code} label="Copy receipt code" size="xs" />
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {doc.similarity_score !== null && doc.similarity_score !== undefined ? <ScoreBadge score={doc.similarity_score} threshold={threshold} size="sm" /> : null}
          {doc.submission_id ? (
            <Link to={`/submissions/${doc.submission_id}/grade`} className="inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 text-xs font-semibold text-action hover:bg-action-soft coarse:min-h-11">
              <ClipboardCheck className="size-3.5" aria-hidden="true" /> Grade
            </Link>
          ) : null}
        </div>
      </header>
      <div ref={ref} onScroll={onScroll} tabIndex={0} aria-label={`${name} text`} className="relative h-[min(70vh,880px)] min-h-[320px] overflow-y-auto overscroll-contain focus-visible:outline-offset-[-2px]">
        {doc.text ? (
          <DocText segments={segments} side={side} onlyMatches={onlyMatches} focused={focused} mono={mono} />
        ) : (
          <p className="px-5 py-10 text-center text-sm text-ink-subtle">No text was extracted from this document.</p>
        )}
      </div>
    </section>
  )
})
