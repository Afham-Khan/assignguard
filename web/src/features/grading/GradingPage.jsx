import { ChevronLeft, ChevronRight, ClipboardCheck } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { formatShortDateTime, formatSmartDate } from '@/core/format'
import { ApiError, errorMessage } from '@/core/query'
import { useCrumb } from '@/core/store'
import { useRoster } from '@/features/assignments/hooks/useTeacherAssignment'
import { RosterStatus } from '@/features/assignments/teacher/SubmissionsTab'
import { PageContainer } from '@/shared/layout/PageContainer'
import { useUnsavedChanges } from '@/shared/lib/useUnsavedChanges'
import { Card, ErrorState, IconButton, Kbd, PageHeader, Skeleton, SkeletonCard, SkeletonText, StatusPill, Tooltip } from '@/shared/ui'
import { DocumentViewer } from './components/DocumentViewer'
import { GradingPanel } from './components/GradingPanel'
import { useReleaseGrade, useSaveGrade, useSubmission } from './hooks/useGrading'

const initialState = (s) => ({
  scores: Object.fromEntries((s.rubric_scores ?? []).map((r) => [r.criterion_id, { points: String(r.points), comment: r.comment ?? '' }])),
  raw: s.grade?.raw_score !== null && s.grade?.raw_score !== undefined && !(s.assignment?.rubric?.length) ? String(s.grade.raw_score) : '',
  feedback: s.grade?.feedback ?? '',
  source: s.grade?.feedback_source ?? 'manual',
})

const snapshot = (st) => JSON.stringify([Object.entries(st.scores).filter(([, v]) => v.points !== '' || v.comment).sort(), st.raw, st.feedback.trim()])
const ROSTER_PARAMS = { per_page: 100, sort: 'name', direction: 'asc' }
const typing = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable || el.getAttribute('role') === 'combobox')

function Workspace({ submission: s }) {
  const navigate = useNavigate()
  const a = s.assignment
  const [state, setState] = useState(() => initialState(s))
  const [base, setBase] = useState(() => snapshot(initialState(s)))
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(null)
  const save = useSaveGrade(s.id, a.id)
  const release = useReleaseGrade(s.id, a.id)
  const dirty = snapshot(state) !== base
  const guard = useUnsavedChanges(dirty && !saving)

  const roster = useRoster(a.id, ROSTER_PARAMS)
  const ids = useMemo(() => (roster.data?.data ?? []).filter((r) => r.submission).map((r) => r.submission.id), [roster.data])
  const at = ids.indexOf(s.id)
  const prevId = at > 0 ? ids[at - 1] : null
  const nextId = at >= 0 && at < ids.length - 1 ? ids[at + 1] : null

  const doSave = async (andRelease) => {
    const rubric = a.rubric ?? []
    const body = {
      feedback: state.feedback.trim() || null,
      feedback_source: state.source,
      ...(rubric.length
        ? { scores: rubric.map((c) => ({ criterion_id: c.id, points: Number(state.scores[c.id]?.points), comment: state.scores[c.id]?.comment?.trim() || null })) }
        : { raw_score: state.raw === '' ? null : Number(state.raw) }),
    }
    setSaving(andRelease ? 'release' : 'save')
    setErrors({})
    try {
      await save.mutateAsync({ body, release: andRelease })
      setBase(snapshot(state))
      toast.success(andRelease ? 'Grade saved and released to the student.' : s.is_released ? 'Grade updated. The student has been notified.' : 'Grade saved. It stays hidden until you release it.')
    } catch (e) {
      if (e instanceof ApiError && e.status === 422 && e.errors) {
        setErrors(Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)])))
        toast.error('Check the highlighted scores.')
      } else toast.error(e.message)
    } finally {
      setSaving(null)
    }
  }

  const doRelease = () =>
    release.mutate(undefined, {
      onSuccess: () => toast.success('Grade released to the student.'),
      onError: (e) => toast.error(e.message),
    })

  const live = useRef({})
  useLayoutEffect(() => {
    live.current = { doSave, prevId, nextId, saving }
  })
  useEffect(() => {
    const onKey = (e) => {
      const { doSave: save_, prevId: p, nextId: n, saving: busy } = live.current
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!busy) save_(false)
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || typing(document.activeElement)) return
      if (e.key === 'j' && n) navigate(`/submissions/${n}/grade`)
      if (e.key === 'k' && p) navigate(`/submissions/${p}/grade`)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  const nav = (
    <div className="flex items-center gap-1">
      <Tooltip content={<span className="inline-flex items-center gap-1.5">Previous student <Kbd>K</Kbd></span>}>
        <IconButton icon={ChevronLeft} label="Previous student" variant="secondary" tooltip={false} disabled={!prevId} onClick={() => navigate(`/submissions/${prevId}/grade`)} />
      </Tooltip>
      <span className="min-w-[64px] text-center text-13 tabular-nums text-ink-muted">{at >= 0 ? `${at + 1} of ${ids.length}` : roster.isPending ? '…' : '—'}</span>
      <Tooltip content={<span className="inline-flex items-center gap-1.5">Next student <Kbd>J</Kbd></span>}>
        <IconButton icon={ChevronRight} label="Next student" variant="secondary" tooltip={false} disabled={!nextId} onClick={() => navigate(`/submissions/${nextId}/grade`)} />
      </Tooltip>
    </div>
  )

  return (
    <>
      <PageHeader
        back={{ to: `/assignments/${a.id}/submissions`, label: a.title }}
        title={s.student?.name ?? 'Submission'}
        badge={<RosterStatus status={s.status} size="md" />}
        meta={
          <>
            {s.student?.student_no ? (
              <>
                <span className="font-mono">{s.student.student_no}</span>
                <span aria-hidden="true">·</span>
              </>
            ) : null}
            <span>
              {a.course?.code} · {a.title}
            </span>
            <span aria-hidden="true">·</span>
            <Tooltip content={formatShortDateTime(s.last_submitted_at)}>
              <span>Submitted {formatSmartDate(s.last_submitted_at, undefined, { inline: true })}</span>
            </Tooltip>
            {s.is_late ? (
              <StatusPill tone="warning" size="sm" dot={false}>
                Late · {s.late_days} {s.late_days === 1 ? 'day' : 'days'}
              </StatusPill>
            ) : null}
          </>
        }
        actions={nav}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
        <div className="min-w-0 lg:sticky-safe lg:top-[calc(var(--topbar-h)+16px)] lg:h-[calc(100vh-var(--topbar-h)-32px)] lg:self-start">
          <DocumentViewer key={s.id} submission={s} assignment={a} />
        </div>
        <GradingPanel submission={s} assignment={a} state={state} setState={setState} errors={errors} onSave={doSave} onRelease={doRelease} saving={saving} releasing={release.isPending} dirty={dirty} />
      </div>
      <p className="mt-4 hidden items-center gap-1.5 text-xs text-ink-subtle lg:flex">
        <Kbd>J</Kbd> next · <Kbd>K</Kbd> previous · <Kbd>Ctrl</Kbd>
        <Kbd>S</Kbd> save
      </p>
      {guard.dialog}
    </>
  )
}

/** /submissions/:submissionId/grade — document on the left, rubric + feedback on the right. */
export default function GradingPage() {
  const { submissionId } = useParams()
  const q = useSubmission(submissionId)
  const s = q.data
  useCrumb(s?.student?.name)

  return (
    <PageContainer width="full" className="max-w-[1600px]">
      {q.isError && !s ? (
        <>
          <PageHeader back title="Grade submission" icon={ClipboardCheck} />
          <Card>
            <ErrorState title={q.error?.status === 404 ? 'Submission not found' : "Couldn't load this submission"} description={errorMessage(q.error)} onRetry={q.error?.status === 404 ? undefined : q.refetch} retrying={q.isFetching} />
          </Card>
        </>
      ) : !s ? (
        <div aria-busy="true">
          <div className="mb-6 space-y-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-80" />
          </div>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
            <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
              <SkeletonText lines={16} />
            </div>
            <div className="space-y-4">
              <SkeletonCard lines={5} />
              <SkeletonCard lines={3} />
            </div>
          </div>
        </div>
      ) : (
        <Workspace key={s.id} submission={s} />
      )}
    </PageContainer>
  )
}
