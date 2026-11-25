import { BookOpen, ClipboardList, FileText, Library, Megaphone, Settings2, Users } from 'lucide-react'
import { Navigate, useParams } from 'react-router'
import { isStudent, useMe } from '@/core/auth'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Card } from '@/shared/ui/Card'
import { EmptyState } from '@/shared/ui/EmptyState'
import { PageHeader } from '@/shared/ui/PageHeader'
import { SectionTabs } from '@/shared/ui/SectionTabs'

const TEACHER_TABS = [
  { key: 'assignments', label: 'Assignments', icon: FileText },
  { key: 'students', label: 'Students', icon: Users },
  { key: 'announcements', label: 'Announcements', icon: Megaphone },
  { key: 'gradebook', label: 'Gradebook', icon: ClipboardList },
  { key: 'references', label: 'References', icon: Library },
  { key: 'settings', label: 'Settings', icon: Settings2 },
]
const STUDENT_TABS = TEACHER_TABS.filter((t) => t.key === 'assignments' || t.key === 'announcements')

/** /courses/:courseId/<tab> — tabs per role (ARCHITECTURE §9). Placeholder body until the courses feature lands. */
export default function CoursePage() {
  const { courseId, '*': rest } = useParams()
  const { user } = useMe()
  const tabs = isStudent(user) ? STUDENT_TABS : TEACHER_TABS
  const tab = (rest ?? '').split('/')[0]
  const current = tabs.find((t) => t.key === tab)
  if (!current) return <Navigate to={`/courses/${courseId}/assignments`} replace />

  return (
    <PageContainer>
      <PageHeader back={{ to: '/courses', label: 'Courses' }} icon={BookOpen} title={`Course #${courseId}`} subtitle="Course details load here." />
      <SectionTabs aria-label="Course sections" items={tabs.map((t) => ({ to: `/courses/${courseId}/${t.key}`, label: t.label, icon: t.icon }))} className="mb-6" />
      <Card>
        <EmptyState icon={current.icon} tone="neutral" title={`${current.label} — coming soon`} description="This section is being built." />
      </Card>
    </PageContainer>
  )
}
