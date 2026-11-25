import { Navigate } from 'react-router'
import { isAdmin, isStudent, isTeacher, useMe } from '@/core/auth'
import { PlaceholderPage } from '@/shared/layout/PlaceholderPage'
import { StudentDashboard } from './StudentDashboard'
import { TeacherDashboard } from './TeacherDashboard'

export default function DashboardPage() {
  const { user } = useMe()
  if (isTeacher(user)) return <TeacherDashboard user={user} />
  if (isStudent(user)) return <StudentDashboard />
  if (isAdmin(user)) return <Navigate to="/admin" replace />
  return <PlaceholderPage title="Dashboard" subtitle="Your week at a glance: what is due, what needs grading and what changed." />
}
