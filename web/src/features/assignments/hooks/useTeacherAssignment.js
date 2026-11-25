import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiMutate, apiQuery } from '@/core/query'
import { uploadRequest } from '@/core/upload'
import { dashboardKeys } from '@/features/dashboard/hooks/useDashboard'
import { assignmentKeys } from './useAssignments'

/**
 * Teacher side of one assignment (extends assignmentKeys additively).
 * stats / roster live beside the detail key so they can be invalidated on their own.
 */
export const teacherAssignmentKeys = {
  stats: (id) => ['assignments', 'stats', String(id)],
  rosters: (id) => ['assignments', 'roster', String(id)],
  roster: (id, params) => ['assignments', 'roster', String(id), params],
}

export const teacherAssignmentApi = {
  create: (courseId, body) => apiMutate({ url: `/courses/${courseId}/assignments`, method: 'POST', body }),
  update: (id, body) => apiMutate({ url: `/assignments/${id}`, method: 'PUT', body }),
  saveRubric: (id, criteria) => apiMutate({ url: `/assignments/${id}/rubric`, method: 'PUT', body: { criteria } }),
  suggestRubric: (id, count) => apiMutate({ url: `/assignments/${id}/rubric/suggest`, method: 'POST', body: count ? { criteria_count: count } : {} }),
  uploadFile: async (id, file) => {
    const data = new FormData()
    data.append('file', file)
    const res = await uploadRequest({ url: `/assignments/${id}/files`, data })
    if (!res.ok) throw new ApiError(res)
    return res.data
  },
  deleteFile: (id, fileId) => apiMutate({ url: `/assignments/${id}/files/${fileId}`, method: 'DELETE' }),
  action: (id, action) => apiMutate({ url: `/assignments/${id}/${action}`, method: 'POST' }),
  remove: (id) => apiMutate({ url: `/assignments/${id}`, method: 'DELETE' }),
  releaseAll: (id) => apiMutate({ url: `/assignments/${id}/release-grades`, method: 'POST' }),
  stats: (id, signal) => apiQuery({ url: `/assignments/${id}/stats`, signal }),
  roster: (id, params, signal) => apiQuery({ url: `/assignments/${id}/submissions`, params, signal }, { withMeta: true }),
}

export function useAssignmentStats(id, options = {}) {
  return useQuery({ queryKey: teacherAssignmentKeys.stats(id), queryFn: ({ signal }) => teacherAssignmentApi.stats(id, signal), enabled: Boolean(id), ...options })
}

/** GET /assignments/{id}/submissions — every student on the roster (missing included). */
export function useRoster(id, params, options = {}) {
  return useQuery({
    queryKey: teacherAssignmentKeys.roster(id, params),
    queryFn: ({ signal }) => teacherAssignmentApi.roster(id, params, signal),
    placeholderData: keepPreviousData,
    enabled: Boolean(id),
    ...options,
  })
}

/** After the assignment itself changed: fresh detail in cache, course lists + dashboard refetch. */
export function useRefreshAssignment() {
  const qc = useQueryClient()
  return (assignment, { stats = false } = {}) => {
    if (assignment?.id) qc.setQueryData(assignmentKeys.detail(assignment.id), assignment)
    qc.invalidateQueries({ queryKey: assignmentKeys.courseLists() })
    qc.invalidateQueries({ queryKey: dashboardKeys.me })
    if (stats && assignment?.id) qc.invalidateQueries({ queryKey: teacherAssignmentKeys.stats(assignment.id) })
  }
}

/** publish · close · reopen · duplicate (all answer the assignment detail). */
export function useAssignmentAction(id, action) {
  const refresh = useRefreshAssignment()
  return useMutation({
    mutationFn: () => teacherAssignmentApi.action(id, action),
    onSuccess: (data) => refresh(data),
  })
}

export function useDeleteAssignment(id) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => teacherAssignmentApi.remove(id),
    onSuccess: () => {
      qc.removeQueries({ queryKey: assignmentKeys.detail(id) })
      qc.invalidateQueries({ queryKey: assignmentKeys.courseLists() })
      qc.invalidateQueries({ queryKey: dashboardKeys.me })
    },
  })
}

/** Grading changed: roster rows, stats, course progress and the dashboard. */
export function invalidateAfterGrading(qc, assignmentId) {
  qc.invalidateQueries({ queryKey: teacherAssignmentKeys.rosters(assignmentId) })
  qc.invalidateQueries({ queryKey: teacherAssignmentKeys.stats(assignmentId) })
  qc.invalidateQueries({ queryKey: assignmentKeys.courseLists() })
  qc.invalidateQueries({ queryKey: dashboardKeys.me })
}

export function useReleaseAll(id) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => teacherAssignmentApi.releaseAll(id),
    onSuccess: () => {
      invalidateAfterGrading(qc, id)
      qc.invalidateQueries({ queryKey: ['submissions', 'detail'] })
    },
  })
}
