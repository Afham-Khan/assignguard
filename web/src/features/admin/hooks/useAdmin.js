import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { dashboardKeys, useDashboard } from '@/features/dashboard/hooks/useDashboard'
import { adminApi } from '../adminApi'

/** Query keys for the admin feature. Mutations invalidate the narrowest keys that changed. */
export const adminKeys = {
  all: ['admin'],
  users: () => ['admin', 'users'],
  userLists: () => ['admin', 'users', 'list'],
  userList: (params) => ['admin', 'users', 'list', params],
  user: (id) => ['admin', 'users', 'detail', String(id)],
  courses: (params) => ['admin', 'courses', params],
  audit: () => ['admin', 'audit'],
  auditList: (params) => ['admin', 'audit', params],
  settings: ['admin', 'settings'],
  integrity: (params) => ['admin', 'integrity', params],
}

/** GET /me/dashboard (admin branch = admin/stats + queue health). Shared key with the dashboard feature. */
export const useAdminOverview = () => useDashboard()

export const useAdminUsers = (params, options = {}) =>
  useQuery({ queryKey: adminKeys.userList(params), queryFn: ({ signal }) => adminApi.users(params, signal), placeholderData: keepPreviousData, ...options })

export const useAdminUser = (id) =>
  useQuery({ queryKey: adminKeys.user(id), queryFn: ({ signal }) => adminApi.user(id, signal), enabled: Boolean(id) })

export const useAdminCourses = (params) =>
  useQuery({ queryKey: adminKeys.courses(params), queryFn: ({ signal }) => adminApi.courses(params, signal), placeholderData: keepPreviousData })

export const useAuditLogs = (params) =>
  useQuery({ queryKey: adminKeys.auditList(params), queryFn: ({ signal }) => adminApi.auditLogs(params, signal), placeholderData: keepPreviousData })

export const useAdminSettings = () => useQuery({ queryKey: adminKeys.settings, queryFn: ({ signal }) => adminApi.settings(signal) })

export const useIntegrityReport = (params = {}, options = {}) =>
  useQuery({ queryKey: adminKeys.integrity(params), queryFn: ({ signal }) => adminApi.integrity(params, signal), placeholderData: keepPreviousData, ...options })

/** Every term that has a course, from the unfiltered integrity report (no terms endpoint exists). */
export function useTerms() {
  const q = useIntegrityReport({}, { select: (d) => Array.from(new Set((d?.courses ?? []).map((c) => c.course.term).filter(Boolean))).sort().reverse() })
  return q.data ?? []
}

/** After any user write: lists, the overview counts and the audit log are stale. */
const afterUserWrite = (qc, id) => {
  qc.invalidateQueries({ queryKey: adminKeys.userLists() })
  qc.invalidateQueries({ queryKey: adminKeys.audit() })
  qc.invalidateQueries({ queryKey: dashboardKeys.me, exact: true })
  if (id) qc.invalidateQueries({ queryKey: adminKeys.user(id), exact: true })
}

export function useCreateUser() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: adminApi.createUser, onSuccess: () => afterUserWrite(qc) })
}

export function useUpdateUser(id) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body) => adminApi.updateUser(id, body),
    onSuccess: (user) => {
      qc.setQueryData(adminKeys.user(id), user)
      qc.invalidateQueries({ queryKey: adminKeys.userLists() })
      qc.invalidateQueries({ queryKey: adminKeys.audit() })
      qc.invalidateQueries({ queryKey: dashboardKeys.me, exact: true })
    },
  })
}

export function useToggleActive() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id) => adminApi.toggleActive(id),
    onSuccess: (user, id) => {
      qc.setQueryData(adminKeys.user(id), (prev) => (prev ? { ...prev, is_active: user.is_active } : prev))
      qc.invalidateQueries({ queryKey: adminKeys.userLists() })
      qc.invalidateQueries({ queryKey: adminKeys.audit() })
      qc.invalidateQueries({ queryKey: dashboardKeys.me, exact: true })
    },
  })
}

export function useSendReset() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id) => adminApi.sendReset(id), onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.audit() }) })
}

export function useImportUsers() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: ({ file, onProgress }) => adminApi.importUsers(file, onProgress), onSuccess: () => afterUserWrite(qc) })
}

export function useUpdateSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: adminApi.updateSettings,
    onSuccess: (data) => {
      if (data) qc.setQueryData(adminKeys.settings, data)
      qc.invalidateQueries({ queryKey: adminKeys.audit() })
      qc.invalidateQueries({ queryKey: dashboardKeys.me, exact: true })
    },
  })
}
