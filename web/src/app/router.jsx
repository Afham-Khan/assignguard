import { Navigate, createBrowserRouter } from 'react-router'
import { AppShell } from '@/shared/layout/AppShell'
import { NotFoundPage, RouteError } from '@/shared/layout/StatusScreens'
import { GuestOnly, HomeRedirect, RequireAuth, RequireRole } from './guards'

/** Lazy page: `page(() => import('…'))` → React Router `lazy` with the module's default export. */
const page = (load) => () => load().then((m) => ({ Component: m.default }))

const STUDENT = ['student']
const TEACHER = ['teacher']
const STAFF = ['teacher', 'admin']
const ADMIN = ['admin']

/**
 * Route tree (ARCHITECTURE §9). `handle.crumb` feeds the topbar breadcrumbs; pages rename the last crumb with useCrumb().
 * Feature agents: replace the placeholder page files, not these routes. Nested tabs live in the page (`/*` splat).
 */
const routes = [
  // Public, signed-out only
  {
    element: <GuestOnly />,
    errorElement: <RouteError />,
    children: [
      { path: '/login', lazy: page(() => import('@/features/auth/LoginPage')) },
      { path: '/register', lazy: page(() => import('@/features/auth/RegisterPage')) },
      { path: '/forgot-password', lazy: page(() => import('@/features/auth/ForgotPasswordPage')) },
      { path: '/reset-password/:token', lazy: page(() => import('@/features/auth/ResetPasswordPage')) },
    ],
  },
  // Public, anyone
  { path: '/verify', errorElement: <RouteError />, lazy: page(() => import('@/features/receipts/VerifyReceiptPage')) },
  { path: '/verify/:code', errorElement: <RouteError />, lazy: page(() => import('@/features/receipts/VerifyReceiptPage')) },

  // Signed in
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomeRedirect /> },
      { path: 'dashboard', handle: { crumb: 'Dashboard' }, lazy: page(() => import('@/features/dashboard/DashboardPage')) },
      { path: 'notifications', handle: { crumb: 'Notifications' }, lazy: page(() => import('@/features/notifications/NotificationsPage')) },
      {
        path: 'settings',
        handle: { crumb: 'Settings' },
        children: [
          { index: true, element: <Navigate to="profile" replace /> },
          { path: 'profile', handle: { crumb: 'Profile' }, lazy: page(() => import('@/features/settings/ProfilePage')) },
          { path: 'security', handle: { crumb: 'Security' }, lazy: page(() => import('@/features/settings/SecurityPage')) },
        ],
      },
      {
        path: 'courses',
        handle: { crumb: 'Courses' },
        children: [
          { index: true, lazy: page(() => import('@/features/courses/CoursesPage')) },
          { path: ':courseId/*', handle: { crumb: 'Course' }, lazy: page(() => import('@/features/courses/CoursePage')) },
        ],
      },
      {
        path: 'assignments',
        children: [
          {
            element: <RequireRole roles={TEACHER} />,
            children: [
              { path: 'new', handle: { crumb: 'New assignment' }, lazy: page(() => import('@/features/assignments/AssignmentEditorPage')) },
              { path: ':assignmentId/edit', handle: { crumb: 'Edit assignment' }, lazy: page(() => import('@/features/assignments/AssignmentEditorPage')) },
            ],
          },
          { path: ':assignmentId/*', handle: { crumb: 'Assignment' }, lazy: page(() => import('@/features/assignments/AssignmentPage')) },
        ],
      },
      {
        element: <RequireRole roles={STAFF} />,
        children: [
          { path: 'submissions/:submissionId/grade', handle: { crumb: 'Grading' }, lazy: page(() => import('@/features/grading/GradingPage')) },
          { path: 'similarity/:matchId', handle: { crumb: 'Compare' }, lazy: page(() => import('@/features/similarity/ComparePage')) },
        ],
      },
      {
        element: <RequireRole roles={TEACHER} />,
        children: [{ path: 'review-queue', handle: { crumb: 'Review queue' }, lazy: page(() => import('@/features/similarity/ReviewQueuePage')) }],
      },
      {
        element: <RequireRole roles={STUDENT} />,
        children: [
          { path: 'my-submissions', handle: { crumb: 'My submissions' }, lazy: page(() => import('@/features/submissions/MySubmissionsPage')) },
          { path: 'grades', handle: { crumb: 'Grades' }, lazy: page(() => import('@/features/grades/GradesPage')) },
        ],
      },
      {
        path: 'admin',
        handle: { crumb: 'Admin' },
        element: <RequireRole roles={ADMIN} />,
        children: [
          { index: true, handle: { crumb: 'Overview' }, lazy: page(() => import('@/features/admin/AdminOverviewPage')) },
          { path: 'users', handle: { crumb: 'Users' }, lazy: page(() => import('@/features/admin/AdminUsersPage')) },
          { path: 'courses', handle: { crumb: 'Courses' }, lazy: page(() => import('@/features/admin/AdminCoursesPage')) },
          { path: 'integrity', handle: { crumb: 'Integrity' }, lazy: page(() => import('@/features/admin/AdminIntegrityPage')) },
          { path: 'audit', handle: { crumb: 'Audit log' }, lazy: page(() => import('@/features/admin/AdminAuditPage')) },
          { path: 'settings', handle: { crumb: 'Settings' }, lazy: page(() => import('@/features/admin/AdminSettingsPage')) },
        ],
      },
      { path: '*', element: <NotFoundPage bare /> },
    ],
  },
]

// Design-system showcase for review (dev builds only). Renders the shell with a preview user, no session needed.
if (import.meta.env.DEV) {
  routes.unshift({ path: '/dev/ui', errorElement: <RouteError />, handle: { crumb: 'UI kit' }, lazy: page(() => import('@/features/dev/UiShowcasePage')) })
}

export const router = createBrowserRouter(routes)
