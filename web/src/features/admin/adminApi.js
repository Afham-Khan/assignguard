import { ApiError, apiMutate, apiQuery } from '@/core/query'
import { uploadRequest } from '@/core/upload'

/** Admin endpoints (ARCHITECTURE §7 "Admin"). Lists resolve to { data, meta }. */
export const adminApi = {
  users: (params, signal) => apiQuery({ url: '/admin/users', params, signal }, { withMeta: true }),
  user: (id, signal) => apiQuery({ url: `/admin/users/${id}`, signal }),
  createUser: (body) => apiMutate({ url: '/admin/users', method: 'POST', body }),
  updateUser: (id, body) => apiMutate({ url: `/admin/users/${id}`, method: 'PUT', body }),
  toggleActive: (id) => apiMutate({ url: `/admin/users/${id}/toggle-active`, method: 'POST' }),
  sendReset: (id) => apiMutate({ url: `/admin/users/${id}/reset-password`, method: 'POST' }),
  importUsers: async (file, onProgress) => {
    const data = new FormData()
    data.append('file', file)
    const res = await uploadRequest({ url: '/admin/users/import', data, onProgress })
    if (!res.ok) throw new ApiError(res)
    return res.data
  },
  courses: (params, signal) => apiQuery({ url: '/admin/courses', params, signal }, { withMeta: true }),
  auditLogs: (params, signal) => apiQuery({ url: '/admin/audit-logs', params, signal }, { withMeta: true }),
  settings: (signal) => apiQuery({ url: '/admin/settings', signal }),
  updateSettings: (body) => apiMutate({ url: '/admin/settings', method: 'PUT', body }),
  integrity: (params, signal) => apiQuery({ url: '/admin/reports/integrity', params, signal }),
}
