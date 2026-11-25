import { useParams } from 'react-router'
import { isStudent, useMe } from '@/core/auth'
import { StudentAssignmentView } from './student/StudentAssignmentView'
import { TeacherAssignmentView } from './teacher/TeacherAssignmentView'

/** /assignments/:assignmentId — students get the brief + submit view; staff get overview · submissions · similarity. */
export default function AssignmentPage() {
  const { assignmentId } = useParams()
  const { user } = useMe()
  if (isStudent(user)) return <StudentAssignmentView key={assignmentId} assignmentId={assignmentId} />
  return <TeacherAssignmentView key={assignmentId} assignmentId={assignmentId} />
}
