import { BarChart3, BookOpen, ClipboardList, FileText, Library, Megaphone, Users } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router'
import { isStudent, isTeacher, useMe } from '@/core/auth'
import { formatCount } from '@/core/format'
import { errorMessage } from '@/core/query'
import { useCrumb } from '@/core/store'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Avatar, Button, Card, ErrorState, PageHeader, SectionTabs, Skeleton, StatusPill } from '@/shared/ui'
import { ArchivedNotice, CourseOwnerActions, JoinCodeChip } from './components/CourseHeaderActions'
import { useCourse } from './hooks/useCourses'
import { AnnouncementsTab } from './tabs/AnnouncementsTab'
import { GradebookTab } from './tabs/GradebookTab'
import { OverviewTab } from './tabs/OverviewTab'
import { ReferencesTab } from './tabs/ReferencesTab'
import { StaffAssignmentsTab } from './tabs/StaffAssignmentsTab'
import { StudentAssignmentsTab } from './tabs/StudentAssignmentsTab'
import { StudentsTab } from './tabs/StudentsTab'

const STAFF_TABS = [
  { key: 'overview', label: 'Overview', icon: BarChart3, Component: OverviewTab },
  { key: 'assignments', label: 'Assignments', icon: FileText, Component: StaffAssignmentsTab },
  { key: 'students', label: 'Students', icon: Users, Component: StudentsTab },
  { key: 'announcements', label: 'Announcements', icon: Megaphone, Component: AnnouncementsTab },
  { key: 'gradebook', label: 'Gradebook', icon: ClipboardList, Component: GradebookTab },
  { key: 'references', label: 'References', icon: Library, Component: ReferencesTab },
]
const STUDENT_TABS = [
  { key: 'assignments', label: 'Assignments', icon: FileText, Component: StudentAssignmentsTab },
  { key: 'announcements', label: 'Announcements', icon: Megaphone, Component: AnnouncementsTab },
]

function HeaderSkeleton() {
  return (
    <div className="mb-6" role="status" aria-label="Loading course">
      <Skeleton className="mb-4 h-4 w-20" />
      <div className="flex items-start gap-3.5">
        <Skeleton className="hidden size-11 rounded-xl sm:block" />
        <div className="flex-1">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-2 h-7 w-72 max-w-full" />
          <Skeleton className="mt-3 h-4 w-56 max-w-full" />
        </div>
      </div>
    </div>
  )
}

/** /courses/:courseId/<tab> — students: assignments · announcements; staff: overview … references. Admin is read-only. */
export default function CoursePage() {
  const { courseId, '*': rest } = useParams()
  const { user } = useMe()
  const student = isStudent(user)
  const tabs = student ? STUDENT_TABS : STAFF_TABS
  const current = tabs.find((t) => t.key === (rest ?? '').split('/')[0])
  const q = useCourse(courseId)
  const course = q.data
  useCrumb(course?.code)

  if (!current) return <Navigate to={`/courses/${courseId}/${tabs[0].key}`} replace />

  if (q.isError && !course) {
    const missing = q.error?.status === 404 || q.error?.status === 403
    return (
      <PageContainer>
        <PageHeader back={{ to: '/courses', label: 'Courses' }} icon={BookOpen} title={missing ? 'Course not available' : 'Course'} />
        <Card>
          <ErrorState
            title={missing ? "You can't open this course" : "Couldn't load this course"}
            description={missing ? 'It may not exist, or you are not enrolled in it.' : errorMessage(q.error)}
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

  const canManage = Boolean(course && isTeacher(user) && course.teacher_id === user.id)
  const Tab = current.Component

  return (
    <PageContainer>
      {!course ? (
        <HeaderSkeleton />
      ) : (
        <PageHeader
          back={{ to: '/courses', label: 'Courses' }}
          icon={BookOpen}
          eyebrow={
            <span className="font-mono normal-case tracking-[0.04em]">
              {course.code}
              {course.section ? ` · Section ${course.section}` : ''}
            </span>
          }
          title={course.title}
          badge={course.is_archived ? <StatusPill status="archived" /> : null}
          meta={
            <>
              {course.teacher ? (
                <span className="inline-flex items-center gap-1.5">
                  <Avatar name={course.teacher.name} size="xs" />
                  {course.teacher.name}
                </span>
              ) : null}
              <span aria-hidden="true">·</span>
              <span>{course.term}</span>
              {!student ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatCount(course.students_count ?? 0)} students</span>
                </>
              ) : null}
            </>
          }
          actions={
            student ? null : (
              <>
                <JoinCodeChip course={course} canManage={canManage} />
                {canManage ? <CourseOwnerActions course={course} /> : null}
              </>
            )
          }
        />
      )}
      {course?.is_archived && !student ? <ArchivedNotice course={course} canRestore={canManage} /> : null}
      <SectionTabs aria-label="Course sections" items={tabs.map((t) => ({ to: `/courses/${courseId}/${t.key}`, label: t.label, icon: t.icon }))} className="mb-6" />
      {/* Archived courses are read-only: tabs get no write actions. */}
      <Tab courseId={courseId} course={course} canManage={canManage && !course?.is_archived} user={user} />
    </PageContainer>
  )
}
