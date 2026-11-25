import { ListOrdered, ScanSearch } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { isTeacher, useMe } from '@/core/auth'
import { formatCount, formatPercent } from '@/core/format'
import { errorMessage } from '@/core/query'
import { useCrumb } from '@/core/store'
import { PageContainer } from '@/shared/layout/PageContainer'
import { cn } from '@/shared/lib/cn'
import { Card, CardHeader, ErrorState, PageHeader, ScoreRing, SegmentedControl, Skeleton, StatusPill, Switch, similarityBand } from '@/shared/ui'
import { DocumentPane } from './components/DocumentPane'
import { ReviewPanel } from './components/ReviewPanel'
import { useMatch } from './hooks/useSimilarity'
import { highlightFor } from './segments'

const nameOf = (side) => (side?.type === 'reference' ? (side.reference?.title ?? 'Reference') : (side?.student?.name ?? 'Student'))
const lengthOf = (r) => (Array.isArray(r) ? Math.max(0, r[1] - r[0]) : 0)

function CompareSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-hidden="true">
      {[0, 1].map((i) => (
        <div key={i} className="rounded-xl border border-line bg-surface p-4 shadow-card">
          <div className="mb-4 flex items-center gap-3">
            <Skeleton className="size-9" rounded="full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
          <div className="space-y-2.5">
            {Array.from({ length: 12 }, (_, j) => (
              <Skeleton key={j} className={cn('h-3.5', j % 4 === 3 ? 'w-2/3' : 'w-full')} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function PassageList({ passages, onPick, focused, compact }) {
  if (!passages.length) return <p className="px-5 py-4 text-13 text-ink-subtle">No passages were stored for this pair.</p>
  if (compact) {
    return (
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-thin" role="list" aria-label="Matched passages">
        {passages.map((p, i) => (
          <button
            key={i}
            type="button"
            role="listitem"
            onClick={() => onPick(i)}
            aria-current={focused === i || undefined}
            className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-13 font-medium coarse:h-11', focused === i ? 'border-action bg-action-soft text-action' : 'border-line-strong bg-surface text-ink hover:bg-surface-hover')}
          >
            <span aria-hidden="true" className={cn('size-2.5 rounded-sm', highlightFor(i))} />#{i + 1}
          </button>
        ))}
      </div>
    )
  }
  return (
    <ol className="max-h-[360px] divide-y divide-line overflow-y-auto">
      {passages.map((p, i) => (
        <li key={i}>
          <button
            type="button"
            onClick={() => onPick(i)}
            aria-current={focused === i || undefined}
            className={cn('flex min-h-11 w-full items-center gap-3 px-5 py-2 text-left text-13 transition-colors hover:bg-surface-hover focus-visible:outline-offset-[-2px]', focused === i && 'bg-action-soft')}
          >
            <span aria-hidden="true" className={cn('size-3 shrink-0 rounded-sm ring-1 ring-line', highlightFor(i))} />
            <span className="w-9 shrink-0 font-semibold tabular-nums text-ink">#{i + 1}</span>
            <span className="min-w-0 flex-1 tabular-nums text-ink-muted">
              {formatCount(lengthOf(p.a))} <span className="text-ink-subtle">/</span> {formatCount(lengthOf(p.b))} chars
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}

/** Side-by-side compare of one matched pair with highlighted passages and the review decision. */
export default function ComparePage() {
  const { matchId } = useParams()
  const { user } = useMe()
  const q = useMatch(matchId)
  const m = q.data
  useCrumb(m ? `${nameOf(m.a)} ↔ ${nameOf(m.b)}` : undefined)

  const [onlyMatches, setOnlyMatches] = useState(false)
  const [sync, setSync] = useState(true)
  const [pane, setPane] = useState('a')
  const [focused, setFocused] = useState(null)
  const aRef = useRef(null)
  const bRef = useRef(null)
  const lock = useRef(null)
  const timer = useRef(0)

  const passages = useMemo(() => m?.passages ?? [], [m])
  const aRanges = useMemo(() => passages.map((p) => p.a), [passages])
  const bRanges = useMemo(() => passages.map((p) => p.b), [passages])
  const threshold = m?.assignment?.similarity_threshold ?? 40

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Proportional scroll sync; the pane being scrolled leads, the other follows without echoing back.
  const follow = useCallback(
    (from) => () => {
      if (!sync) return
      if (lock.current && lock.current !== from) return
      const src = from === 'a' ? aRef.current : bRef.current
      const dst = from === 'a' ? bRef.current : aRef.current
      if (!src || !dst || dst.offsetParent === null) return
      lock.current = from
      const ratio = src.scrollTop / Math.max(1, src.scrollHeight - src.clientHeight)
      dst.scrollTop = ratio * (dst.scrollHeight - dst.clientHeight)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => (lock.current = null), 80)
    },
    [sync],
  )

  const pick = (i) => {
    lock.current = 'nav'
    ;[
      ['a', aRef.current],
      ['b', bRef.current],
    ].forEach(([side, el]) => {
      const mark = el?.querySelector(`#${side}-p-${i}`)
      if (el && mark) el.scrollTo({ top: Math.max(0, mark.offsetTop - 48), behavior: 'smooth' })
    })
    setFocused(i)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      lock.current = null
      setFocused(null)
    }, 1400)
  }

  if (q.isError && !m) {
    return (
      <PageContainer>
        <PageHeader back title="Compare" icon={ScanSearch} />
        <Card>
          <ErrorState
            title={q.error?.status === 404 ? 'Match not found' : "Couldn't load this match"}
            description={q.error?.status === 404 ? 'It may have been removed after a re-check.' : errorMessage(q.error)}
            onRetry={q.error?.status === 404 ? undefined : q.refetch}
            retrying={q.isFetching}
          />
        </Card>
      </PageContainer>
    )
  }

  const band = m ? similarityBand(m.score, threshold) : null
  const mono = m?.assignment?.kind === 'code'

  return (
    <PageContainer>
      <PageHeader
        back={m ? { to: `/assignments/${m.assignment.id}/similarity`, label: m.assignment.title } : true}
        icon={ScanSearch}
        title={m ? `${nameOf(m.a)} ↔ ${nameOf(m.b)}` : 'Compare'}
        badge={m ? <StatusPill status={m.review_status} /> : null}
        meta={
          m ? (
            <>
              <span>
                {m.assignment.course?.code} · {m.assignment.title}
              </span>
              <span>Flag threshold {threshold}%</span>
            </>
          ) : (
            <Skeleton className="h-4 w-48" />
          )
        }
      />

      {!m ? (
        <CompareSkeleton />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-4">
            <Card className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-5">
              <ScoreRing score={m.score} threshold={threshold} size={56} label="Similarity" />
              <dl className="flex flex-wrap gap-x-6 gap-y-2 text-13">
                <div>
                  <dt className="text-ink-subtle">Coverage A / B</dt>
                  <dd className="font-medium tabular-nums text-ink">
                    {formatPercent(m.a_coverage)} / {formatPercent(m.b_coverage)}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-subtle">Shared fingerprints</dt>
                  <dd className="font-medium tabular-nums text-ink">{formatCount(m.shared_fingerprints)}</dd>
                </div>
                <div>
                  <dt className="text-ink-subtle">Passages</dt>
                  <dd className="font-medium tabular-nums text-ink">{passages.length}</dd>
                </div>
              </dl>
              <div className="flex w-full flex-wrap items-center gap-x-5 gap-y-2 sm:ml-auto sm:w-auto">
                <Switch label="Only matches" checked={onlyMatches} onCheckedChange={setOnlyMatches} className="gap-3" />
                <Switch label="Sync scroll" checked={sync} onCheckedChange={setSync} className="max-md:hidden gap-3" />
              </div>
            </Card>

            <div className="xl:hidden">
              <PassageList passages={passages} onPick={pick} focused={focused} compact />
            </div>

            <SegmentedControl
              className="md:hidden"
              fullWidth
              aria-label="Document"
              value={pane}
              onValueChange={setPane}
              options={[
                { value: 'a', label: nameOf(m.a).split(' ')[0] },
                { value: 'b', label: nameOf(m.b).split(' ')[0] },
              ]}
            />

            <div className="grid gap-4 md:grid-cols-2">
              <DocumentPane
                ref={aRef}
                doc={m.a}
                ranges={aRanges}
                side="a"
                label="Document A"
                onlyMatches={onlyMatches}
                focused={focused}
                mono={mono}
                threshold={threshold}
                onScroll={follow('a')}
                className={cn(pane !== 'a' && 'max-md:hidden')}
              />
              <DocumentPane
                ref={bRef}
                doc={m.b}
                ranges={bRanges}
                side="b"
                label="Document B"
                onlyMatches={onlyMatches}
                focused={focused}
                mono={mono}
                threshold={threshold}
                onScroll={follow('b')}
                className={cn(pane !== 'b' && 'max-md:hidden')}
              />
            </div>
            <p className="text-13 text-ink-subtle">
              {band.key === 'high' ? 'Above the flag threshold. ' : ''}A score is a flag, not a verdict. One long highlighted block usually means copying; many short scattered ones usually mean shared terms or a common source.
            </p>
          </div>

          <aside className="min-w-0 space-y-4 xl:sticky-safe xl:top-[calc(var(--topbar-h)+16px)] xl:self-start">
            <ReviewPanel key={m.id} match={m} canReview={isTeacher(user)} />
            <Card className="max-xl:hidden">
              <CardHeader title="Passages" icon={ListOrdered} description="Click one to jump both documents to it." />
              <PassageList passages={passages} onPick={pick} focused={focused} />
            </Card>
          </aside>
        </div>
      )}
    </PageContainer>
  )
}
