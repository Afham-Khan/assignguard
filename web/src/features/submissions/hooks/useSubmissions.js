import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiQuery } from '@/core/query'
import { uploadRequest } from '@/core/upload'
import { assignmentKeys } from '@/features/assignments/hooks/useAssignments'
import { dashboardKeys } from '@/features/dashboard/hooks/useDashboard'
import { downloadFile } from '@/shared/lib/download'

export const submissionKeys = {
  mine: (assignmentId) => ['submissions', 'mine', String(assignmentId)],
  receipt: (versionId) => ['submissions', 'receipt', String(versionId)],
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
    },
  })
}

export const downloadVersion = (version) => downloadFile({ url: `/versions/${version.id}/download`, fallbackName: version.original_name || 'submission' })
