import { Navigate } from 'react-router'
import { isAdmin, isStudent, isTeacher, useMe } from '@/core/auth'
import { StudentDashboard } from './StudentDashboard'
import { TeacherDashboard } from './TeacherDashboard'

export default function DashboardPage() {
  const { user } = useMe()
  if (isTeacher(user)) return <TeacherDashboard user={user} />
  if (isStudent(user)) return <StudentDashboard />
  if (isAdmin(user)) return <Navigate to="/admin" replace />
  return <Navigate to="/login" replace />
}
