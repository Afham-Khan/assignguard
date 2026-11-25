import { useParams, useSearchParams } from 'react-router'
import { PlaceholderPage } from '@/shared/layout/PlaceholderPage'

export default function AssignmentEditorPage() {
  const { assignmentId } = useParams()
  const [sp] = useSearchParams()
  const courseId = sp.get('course')
  return <PlaceholderPage title={assignmentId ? 'Edit assignment' : 'New assignment'} subtitle="Details, submission rules, rubric, files and starter text." back={courseId ? { to: `/courses/${courseId}/assignments`, label: 'Course' } : assignmentId ? { to: `/assignments/${assignmentId}`, label: 'Assignment' } : true} />
}
