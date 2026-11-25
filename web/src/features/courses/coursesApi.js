import { ApiError, apiMutate, apiQuery } from '@/core/query'
import { uploadRequest } from '@/core/upload'

/** Courses, enrolment, announcements, gradebook and reference documents (ARCHITECTURE §7 "Courses"). */
export const coursesApi = {
  list: (params, signal) => apiQuery({ url: '/courses', params, signal }, { withMeta: true }),
  terms: (signal) => apiQuery({ url: '/courses/terms', signal }),
  get: (id, signal) => apiQuery({ url: `/courses/${id}`, signal }),
  create: (body) => apiMutate({ url: '/courses', method: 'POST', body }),
  update: (id, body) => apiMutate({ url: `/courses/${id}`, method: 'PUT', body }),
  archive: (id) => apiMutate({ url: `/courses/${id}/archive`, method: 'POST' }),
  unarchive: (id) => apiMutate({ url: `/courses/${id}/unarchive`, method: 'POST' }),
  regenerateJoinCode: (id) => apiMutate({ url: `/courses/${id}/join-code`, method: 'POST' }),
  toggleJoin: (id) => apiMutate({ url: `/courses/${id}/toggle-join`, method: 'POST' }),
  join: (code) => apiMutate({ url: '/courses/join', method: 'POST', body: { code } }),

  students: (id, params, signal) => apiQuery({ url: `/courses/${id}/students`, params, signal }, { withMeta: true }),
  addStudents: (id, emails) => apiMutate({ url: `/courses/${id}/students`, method: 'POST', body: { emails } }),
  importStudents: async (id, file, onProgress) => {
    const data = new FormData()
    data.append('file', file)
    const res = await uploadRequest({ url: `/courses/${id}/students/import`, data, onProgress })
    if (!res.ok) throw new ApiError(res)
    return res.data
  },
  unenrol: (id, studentId) => apiMutate({ url: `/courses/${id}/students/${studentId}`, method: 'DELETE' }),

  announcements: (id, params, signal) => apiQuery({ url: `/courses/${id}/announcements`, params, signal }, { withMeta: true }),
  createAnnouncement: (id, body) => apiMutate({ url: `/courses/${id}/announcements`, method: 'POST', body }),
  updateAnnouncement: (announcementId, body) => apiMutate({ url: `/announcements/${announcementId}`, method: 'PUT', body }),
  deleteAnnouncement: (announcementId) => apiMutate({ url: `/announcements/${announcementId}`, method: 'DELETE' }),

  gradebook: (id, signal) => apiQuery({ url: `/courses/${id}/gradebook`, signal }),

  references: (id, signal) => apiQuery({ url: `/courses/${id}/references`, signal }),
  uploadReference: async (id, { file, title, assignment_id }, onProgress) => {
    const data = new FormData()
    data.append('file', file)
    if (title) data.append('title', title)
    if (assignment_id) data.append('assignment_id', String(assignment_id))
    const res = await uploadRequest({ url: `/courses/${id}/references`, data, onProgress })
    if (!res.ok) throw new ApiError(res)
    return res.data
  },
  deleteReference: (referenceId) => apiMutate({ url: `/references/${referenceId}`, method: 'DELETE' }),
}
