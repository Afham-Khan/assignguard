import { BookOpen, FilePlus2, FileText } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { errorMessage } from '@/core/query'
import { useCrumb } from '@/core/store'
import { useCourse } from '@/features/courses/hooks/useCourses'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, SkeletonCard, StatusPill } from '@/shared/ui'
import { assignmentStatusKey } from '@/features/courses/tabs/OverviewTab'
import { AssignmentEditor } from './editor/AssignmentEditor'
import { useAssignment } from './hooks/useAssignments'

function EditorSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)] xl:gap-8" aria-hidden="true">
      <div className="hidden space-y-2 lg:block">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
      <div className="space-y-5">
        <SkeletonCard lines={4} />
        <SkeletonCard lines={3} />
      </div>
    </div>
  )
}

/** /assignments/new?course=ID and /assignments/:assignmentId/edit */
export default function AssignmentEditorPage() {
  const { assignmentId } = useParams()
  const [sp] = useSearchParams()
  const editing = Boolean(assignmentId)
  const q = useAssignment(assignmentId)
  const courseId = editing ? q.data?.course_id : sp.get('course')
  const course = useCourse(editing ? null : courseId)
  const a = q.data
  const code = a?.course?.code ?? course.data?.code
  useCrumb(editing ? a?.title : code ? `New in ${code}` : undefined)

  const back = editing ? { to: `/assignments/${assignmentId}/overview`, label: a?.title ?? 'Assignment' } : courseId ? { to: `/courses/${courseId}/assignments`, label: code ?? 'Course' } : { to: '/courses', label: 'Courses' }

  if (!editing && !courseId) {
    return (
      <PageContainer width="lg">
        <PageHeader back={back} icon={FilePlus2} title="New assignment" />
        <Card>
          <EmptyState icon={BookOpen} title="Choose a course first" description="Assignments belong to a course. Open one of your courses and create the assignment from there." action={<Button asChild><Link to="/courses">Go to courses</Link></Button>} />
        </Card>
      </PageContainer>
    )
  }

  const failed = editing ? q.isError && !a : course.isError && !course.data
  if (failed) {
    const err = editing ? q.error : course.error
    return (
      <PageContainer width="lg">
        <PageHeader back={back} icon={FileText} title={editing ? 'Edit assignment' : 'New assignment'} />
        <Card>
          <ErrorState title={err?.status === 404 ? 'Not found' : "Couldn't load this"} description={err?.status === 404 ? 'It may have been deleted, or it belongs to another teacher.' : errorMessage(err)} onRetry={err?.status === 404 ? undefined : editing ? q.refetch : course.refetch} />
        </Card>
      </PageContainer>
    )
  }

  const ready = editing ? Boolean(a) : true
  return (
    <PageContainer>
      <PageHeader
        back={back}
        icon={editing ? FileText : FilePlus2}
        title={editing ? 'Edit assignment' : 'New assignment'}
        badge={a ? <StatusPill status={assignmentStatusKey(a)} /> : null}
        subtitle={editing ? a?.title : code ? `${code} · ${course.data?.title ?? ''}` : 'Details, schedule, rules, integrity, rubric and files on one page.'}
      />
      {ready ? <AssignmentEditor key={a?.id ?? 'new'} assignment={a} courseId={courseId} /> : <EditorSkeleton />}
    </PageContainer>
  )
}
