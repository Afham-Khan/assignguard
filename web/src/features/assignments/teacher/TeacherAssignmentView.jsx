import { BarChart3, CalendarClock, Copy, FileText, Inbox, Lock, MoreHorizontal, Pencil, ScanSearch, Send, Trash2, Unlock } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { isTeacher, useMe } from '@/core/auth'
import { dueLabel, formatShortDateTime } from '@/core/format'
import { errorMessage } from '@/core/query'
import { useCrumb } from '@/core/store'
import { assignmentStatusKey } from '@/features/courses/tabs/OverviewTab'
import { PageContainer } from '@/shared/layout/PageContainer'
import {
  Button,
  Card,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  ErrorState,
  IconButton,
  PageHeader,
  SectionTabs,
  Skeleton,
  SkeletonCard,
  StatusPill,
} from '@/shared/ui'
import { useAssignment } from '../hooks/useAssignments'
import { useAssignmentAction, useAssignmentStats, useDeleteAssignment, useReleaseAll } from '../hooks/useTeacherAssignment'
import { OverviewTab } from './OverviewTab'
import { SimilarityTab } from './SimilarityTab'
import { SubmissionsTab } from './SubmissionsTab'

const TABS = [
  { key: 'overview', label: 'Overview', icon: BarChart3 },
  { key: 'submissions', label: 'Submissions', icon: Inbox },
  { key: 'similarity', label: 'Similarity', icon: ScanSearch },
]

/** Business codes from publish / reopen that the teacher fixes in the editor. */
const FIX_IN_EDITOR = new Set(['due-date-required', 'due-in-past', 'rubric-required'])

function HeaderSkeleton() {
  return (
    <div className="mb-6 space-y-3" aria-hidden="true">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-8 w-2/3 max-w-md" />
      <Skeleton className="h-4 w-60" />
    </div>
  )
}

/** Staff workspace for one assignment: header with lifecycle actions, then overview · submissions · similarity. */
export function TeacherAssignmentView({ assignmentId }) {
  const { '*': rest } = useParams()
  const navigate = useNavigate()
  const { user } = useMe()
  const canManage = isTeacher(user)
  const q = useAssignment(assignmentId)
  const a = q.data
  const stats = useAssignmentStats(assignmentId)
  useCrumb(a?.title)

  const publish = useAssignmentAction(assignmentId, 'publish')
  const close = useAssignmentAction(assignmentId, 'close')
  const reopen = useAssignmentAction(assignmentId, 'reopen')
  const duplicate = useAssignmentAction(assignmentId, 'duplicate')
  const remove = useDeleteAssignment(assignmentId)
  const releaseAll = useReleaseAll(assignmentId)
  const [confirm, setConfirm] = useState(null)

  const tab = (rest ?? '').split('/')[0]
  const current = TABS.find((t) => t.key === tab)
  if (!current) return <Navigate to={`/assignments/${assignmentId}/overview`} replace />

  if (q.isError && !a) {
    return (
      <PageContainer>
        <PageHeader back={{ to: '/courses', label: 'Courses' }} title="Assignment" icon={FileText} />
        <Card>
          <ErrorState
            title={q.error?.status === 404 ? 'Assignment not found' : "Couldn't load this assignment"}
            description={q.error?.status === 404 ? 'It may have been deleted, or it belongs to another teacher.' : errorMessage(q.error)}
            onRetry={q.error?.status === 404 ? undefined : q.refetch}
            retrying={q.isFetching}
          />
        </Card>
      </PageContainer>
    )
  }

  const run = (mutation, success, after) =>
    mutation.mutate(undefined, {
      onSuccess: (data) => {
        toast.success(success)
        setConfirm(null)
        after?.(data)
      },
      onError: (error) => {
        setConfirm(null)
        toast.error(error.message, FIX_IN_EDITOR.has(error.code) ? { action: { label: 'Edit', onClick: () => navigate(`/assignments/${assignmentId}/edit`) } } : undefined)
      },
    })

  const toRelease = Math.max(0, (stats.data?.graded ?? 0) - (stats.data?.released ?? 0))
  const statusKey = a ? assignmentStatusKey(a) : null
  const due = a ? dueLabel(a.due_at) : null

  const primary = !a || !canManage ? null : a.status === 'draft' ? (
    <Button icon={Send} loading={publish.isPending} onClick={() => run(publish, a.publish_at && new Date(a.publish_at) > new Date() ? 'Assignment scheduled.' : 'Assignment published. Students have been notified.')}>
      Publish
    </Button>
  ) : a.status === 'published' ? (
    <Button variant="secondary" icon={Lock} onClick={() => setConfirm('close')}>
      Close
    </Button>
  ) : (
    <Button variant="secondary" icon={Unlock} loading={reopen.isPending} onClick={() => run(reopen, 'Assignment reopened.')}>
      Reopen
    </Button>
  )

  return (
    <PageContainer>
      {!a ? (
        <HeaderSkeleton />
      ) : (
        <PageHeader
          back={{ to: `/courses/${a.course_id}/assignments`, label: a.course?.code ?? 'Course' }}
          title={a.title}
          badge={<StatusPill status={statusKey} />}
          meta={
            <>
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-4" aria-hidden="true" />
                Due {formatShortDateTime(a.due_at)}
              </span>
              {a.status === 'published' && !a.is_scheduled ? (
                <StatusPill tone={due.tone === 'danger' ? 'neutral' : due.tone} size="sm" dot={false}>
                  {due.tone === 'danger' ? (a.is_open ? 'Late window open' : 'Past due') : due.text}
                </StatusPill>
              ) : null}
              {a.is_scheduled ? <span>Visible from {formatShortDateTime(a.publish_at)}</span> : null}
              <span>{a.kind === 'code' ? 'Code' : 'Text'} · {Number(a.max_points)} points</span>
            </>
          }
          actions={
            canManage ? (
              <>
                <Button asChild variant="secondary" icon={Pencil}>
                  <Link to={`/assignments/${a.id}/edit`}>Edit</Link>
                </Button>
                {primary}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <IconButton icon={MoreHorizontal} label="More actions" variant="secondary" className="max-sm:!flex-none" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-60">
                    <DropdownMenuItem icon={Send} disabled={toRelease === 0} onSelect={() => setConfirm('release')}>
                      Release graded ({toRelease})
                    </DropdownMenuItem>
                    <DropdownMenuItem icon={Copy} onSelect={() => run(duplicate, 'Copy created as a draft.', (copy) => navigate(`/assignments/${copy.id}/edit`))}>
                      Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem icon={Trash2} danger disabled={Boolean(a.has_submissions)} onSelect={() => setConfirm('delete')}>
                      {a.has_submissions ? 'Delete (has submissions)' : 'Delete'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : null
          }
        />
      )}

      <SectionTabs
        aria-label="Assignment sections"
        className="mb-6"
        items={TABS.map((t) => ({
          to: `/assignments/${assignmentId}/${t.key}`,
          label: t.label,
          icon: t.icon,
          count: t.key === 'submissions' ? stats.data?.submitted : t.key === 'similarity' ? stats.data?.flagged : undefined,
        }))}
      />

      {!a ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : current.key === 'overview' ? (
        <OverviewTab assignment={a} stats={stats} />
      ) : current.key === 'submissions' ? (
        <SubmissionsTab assignment={a} />
      ) : (
        <SimilarityTab assignment={a} canManage={canManage} />
      )}

      <ConfirmDialog
        open={confirm === 'close'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Close this assignment?"
        description="Students can no longer submit or upload new versions. Grading and similarity keep working, and you can reopen it while the deadline is ahead."
        confirmLabel="Close assignment"
        danger={false}
        icon={Lock}
        loading={close.isPending}
        onConfirm={() => run(close, 'Assignment closed.')}
      />
      <ConfirmDialog
        open={confirm === 'release'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Release ${toRelease} ${toRelease === 1 ? 'grade' : 'grades'}?`}
        description={`${toRelease} graded ${toRelease === 1 ? 'submission' : 'submissions'} will become visible to ${toRelease === 1 ? 'its student' : 'their students'}, with scores, rubric breakdown and feedback. Each student is notified.`}
        confirmLabel={`Release ${toRelease}`}
        danger={false}
        icon={Send}
        loading={releaseAll.isPending}
        onConfirm={() => run(releaseAll, toRelease === 1 ? 'Released 1 grade.' : `Released ${toRelease} grades.`)}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Delete this assignment?"
        description="The assignment, its rubric and handout files are removed permanently. This cannot be undone."
        confirmLabel="Delete assignment"
        loading={remove.isPending}
        onConfirm={() => run(remove, 'Assignment deleted.', () => navigate(`/courses/${a.course_id}/assignments`, { replace: true }))}
      />
    </PageContainer>
  )
}
