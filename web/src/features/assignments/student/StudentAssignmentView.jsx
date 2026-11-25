import { FileCode2, FileText } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { formatScore } from '@/core/format'
import { errorMessage } from '@/core/query'
import { useCrumb } from '@/core/store'
import { ReceiptSheet } from '@/features/submissions/components/ReceiptSheet'
import { useMySubmission } from '@/features/submissions/hooks/useSubmissions'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Button, Card, ErrorState, PageHeader, Skeleton, SkeletonCard, StatusPill } from '@/shared/ui'
import { studentStatus } from '../assignmentStatus'
import { useAssignment } from '../hooks/useAssignments'
import { DueCard, FilesCard, InstructionsCard, RubricCard, StarterCard } from './BriefSections'
import { GradeSection } from './GradeSection'
import { RulesCard, SubmitPanel } from './SubmitPanel'
import { VersionHistory } from './VersionHistory'

function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading assignment">
      <div className="mb-6">
        <Skeleton className="mb-4 h-4 w-16" />
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="mt-3 h-4 w-56" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6 max-lg:order-last">
          <SkeletonCard lines={6} icon={false} />
          <SkeletonCard lines={3} icon={false} />
        </div>
        <div className="flex flex-col gap-6">
          <SkeletonCard lines={1} icon={false} />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

/** /assignments/:id for students: the brief on the left, deadline + rules + submit on a sticky right rail. */
export function StudentAssignmentView({ assignmentId }) {
  const q = useAssignment(assignmentId)
  const mine = useMySubmission(assignmentId)
  const [receiptFor, setReceiptFor] = useState(null)
  const a = q.data
  useCrumb(a ? [{ label: a.course?.code ?? 'Course', to: `/courses/${a.course_id}/assignments` }, { label: a.title }] : null)
  const openReceipt = useCallback((versionId) => setReceiptFor(versionId), [])

  if (q.isPending)
    return (
      <PageContainer>
        <PageSkeleton />
      </PageContainer>
    )
  if (q.isError) {
    const missing = q.error?.status === 404 || q.error?.status === 403
    return (
      <PageContainer>
        <PageHeader back={{ to: '/courses', label: 'Courses' }} icon={FileText} title={missing ? 'Assignment not available' : 'Assignment'} />
        <Card>
          <ErrorState
            title={missing ? "You can't open this assignment" : "Couldn't load this assignment"}
            description={missing ? 'It may not be published yet, or you are not enrolled in its course.' : errorMessage(q.error)}
            onRetry={missing ? undefined : q.refetch}
            retrying={q.isFetching}
          />
          {missing ? (
            <div className="-mt-10 flex justify-center pb-10">
              <Button asChild variant="secondary" size="sm">
                <Link to="/courses">Back to courses</Link>
              </Button>
            </div>
          ) : null}
        </Card>
      </PageContainer>
    )
  }

  const submission = mine.data?.submission ?? a.my_submission ?? null
  const status = studentStatus(a, submission)
  const released = Boolean(submission?.is_released && submission?.grade?.final_score !== null && submission?.grade?.final_score !== undefined)

  return (
    <PageContainer>
      <PageHeader
        back={{ to: `/courses/${a.course_id}/assignments`, label: a.course?.code ?? 'Course' }}
        icon={a.kind === 'code' ? FileCode2 : FileText}
        eyebrow={a.course ? <span className="normal-case tracking-normal">{a.course.title}</span> : null}
        title={a.title}
        badge={
          <StatusPill tone={status.tone} size="md">
            {status.label}
          </StatusPill>
        }
        meta={
          <>
            <span>{formatScore(a.max_points)} points</span>
            <span aria-hidden="true">·</span>
            <span>{a.kind === 'code' ? 'Code assignment' : 'Written assignment'}</span>
            {a.rubric?.length ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{a.rubric.length} rubric criteria</span>
              </>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6 max-lg:order-last">
          {released ? <GradeSection assignment={a} submission={submission} /> : null}
          <InstructionsCard assignment={a} />
          <StarterCard text={a.starter_text} />
          <FilesCard files={a.files} />
          <RubricCard rubric={a.rubric} maxPoints={a.max_points} />
        </div>
        <aside aria-label="Deadline and submission" className="min-w-0">
          <div className="flex flex-col gap-6 lg:sticky lg:top-[calc(var(--topbar-h)+24px)]">
            <DueCard assignment={a} submitted={Boolean(submission?.attempts)} />
            <RulesCard assignment={a} mine={mine.data} className="max-lg:order-last" />
            {mine.isError ? (
              <Card>
                <ErrorState compact description={errorMessage(mine.error)} onRetry={mine.refetch} retrying={mine.isFetching} />
              </Card>
            ) : (
              <SubmitPanel assignment={a} mine={mine.data} minePending={mine.isPending} onReceipt={openReceipt} />
            )}
          </div>
        </aside>
      </div>

      {submission?.versions?.length ? (
        <div className="mt-6">
          <VersionHistory submission={submission} assignment={a} onReceipt={openReceipt} />
        </div>
      ) : null}

      <ReceiptSheet open={receiptFor !== null} onOpenChange={(o) => !o && setReceiptFor(null)} versionId={receiptFor} />
    </PageContainer>
  )
}
