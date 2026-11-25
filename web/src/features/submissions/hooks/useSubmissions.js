import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiQuery } from '@/core/query'
import { uploadRequest } from '@/core/upload'
import { assignmentKeys } from '@/features/assignments/hooks/useAssignments'
import { courseKeys } from '@/features/courses/hooks/useCourses'
import { dashboardKeys } from '@/features/dashboard/hooks/useDashboard'
import { downloadFile } from '@/shared/lib/download'

export const submissionKeys = {
  mine: (assignmentId) => ['submissions', 'mine', String(assignmentId)],
  receipt: (versionId) => ['submissions', 'receipt', String(versionId)],
  myLists: () => ['submissions', 'me'],
  myList: (params) => ['submissions', 'me', params],
  myGrades: ['me', 'grades'],
}

/** GET /me/submissions — the student's rows across every enrolled course (server paged, filtered, sorted). */
export function useMySubmissions(params, options = {}) {
  return useQuery({
    queryKey: submissionKeys.myList(params),
    queryFn: ({ signal }) => apiQuery({ url: '/me/submissions', params, signal }, { withMeta: true }),
    placeholderData: keepPreviousData,
    ...options,
  })
}

/** GET /me/grades → [{ course{…, is_archived}, assignments[{ status, final_score, … }], total{ earned, possible, percent } }] */
export function useMyGrades(options = {}) {
  return useQuery({ queryKey: submissionKeys.myGrades, queryFn: ({ signal }) => apiQuery({ url: '/me/grades', signal }), ...options })
}

/** GET /assignments/{id}/my-submission → { submission|null, attempts_used, attempts_left, can_submit, blocked_reason } */
export function useMySubmission(assignmentId, options = {}) {
  return useQuery({
    queryKey: submissionKeys.mine(assignmentId),
    queryFn: ({ signal }) => apiQuery({ url: `/assignments/${assignmentId}/my-submission`, signal }),
    enabled: Boolean(assignmentId),
    ...options,
  })
}

/** GET /versions/{id}/receipt */
export function useReceipt(versionId, options = {}) {
  return useQuery({
    queryKey: submissionKeys.receipt(versionId),
    queryFn: ({ signal }) => apiQuery({ url: `/versions/${versionId}/receipt`, signal }),
    enabled: Boolean(versionId),
    staleTime: Infinity,
    ...options,
  })
}

/** POST /assignments/{id}/submit (multipart file + note) with upload progress. Resolves { submission, version }. */
export function useSubmit(assignmentId, courseId) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ file, note, onProgress, signal }) => {
      const data = new FormData()
      data.append('file', file)
      if (note?.trim()) data.append('note', note.trim())
      const res = await uploadRequest({ url: `/assignments/${assignmentId}/submit`, data, onProgress, signal })
      if (!res.ok) throw new ApiError(res)
      return res.data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: submissionKeys.mine(assignmentId) })
      qc.invalidateQueries({ queryKey: assignmentKeys.detail(assignmentId) })
      if (courseId) qc.invalidateQueries({ queryKey: ['assignments', 'course', String(courseId)] })
      qc.invalidateQueries({ queryKey: dashboardKeys.me })
      qc.invalidateQueries({ queryKey: submissionKeys.myLists() })
      qc.invalidateQueries({ queryKey: submissionKeys.myGrades, exact: true })
      qc.invalidateQueries({ queryKey: courseKeys.lists() })
    },
  })
}

export const downloadVersion = (version) => downloadFile({ url: `/versions/${version.id}/download`, fallbackName: version.original_name || 'submission' })
