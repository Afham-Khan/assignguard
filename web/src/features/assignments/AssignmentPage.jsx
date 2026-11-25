import { BarChart3, FileText, Inbox, ScanSearch, Upload } from 'lucide-react'
import { Navigate, useParams } from 'react-router'
import { isStudent, useMe } from '@/core/auth'
import { PageContainer } from '@/shared/layout/PageContainer'
import { Card } from '@/shared/ui/Card'
import { EmptyState } from '@/shared/ui/EmptyState'
import { PageHeader } from '@/shared/ui/PageHeader'
import { SectionTabs } from '@/shared/ui/SectionTabs'

const TEACHER_TABS = [
  { key: 'overview', label: 'Overview', icon: BarChart3 },
  { key: 'submissions', label: 'Submissions', icon: Inbox },
  { key: 'similarity', label: 'Similarity', icon: ScanSearch },
]
const STUDENT_TABS = [
  { key: 'brief', label: 'Brief', icon: FileText },
  { key: 'submit', label: 'Submission', icon: Upload },
]

/** /assignments/:assignmentId/<tab> — teacher: overview · submissions · similarity; student: brief · submission. */
export default function AssignmentPage() {
  const { assignmentId, '*': rest } = useParams()
  const { user } = useMe()
  const tabs = isStudent(user) ? STUDENT_TABS : TEACHER_TABS
  const current = tabs.find((t) => t.key === (rest ?? '').split('/')[0])
  if (!current) return <Navigate to={`/assignments/${assignmentId}/${tabs[0].key}`} replace />

  return (
    <PageContainer>
      <PageHeader back={true} icon={FileText} title={`Assignment #${assignmentId}`} subtitle="Assignment details load here." />
      <SectionTabs aria-label="Assignment sections" items={tabs.map((t) => ({ to: `/assignments/${assignmentId}/${t.key}`, label: t.label, icon: t.icon }))} className="mb-6" />
      <Card>
        <EmptyState icon={current.icon} tone="neutral" title={`${current.label} — coming soon`} description="This section is being built." />
      </Card>
    </PageContainer>
  )
}
