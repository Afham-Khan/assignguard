import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiMutate, apiQuery } from '@/core/query'
import { invalidateAfterGrading } from '@/features/assignments/hooks/useTeacherAssignment'

export const gradingKeys = {
  submissions: () => ['submissions', 'detail'],
  submission: (id) => ['submissions', 'detail', String(id)],
  text: (versionId) => ['submissions', 'text', String(versionId)],
}

export const gradingApi = {
  submission: (id, signal) => apiQuery({ url: `/submissions/${id}`, signal }),
  text: (versionId, signal) => apiQuery({ url: `/versions/${versionId}/text`, signal }),
  grade: (id, body) => apiMutate({ url: `/submissions/${id}/grade`, method: 'PUT', body }),
  release: (id) => apiMutate({ url: `/submissions/${id}/release`, method: 'POST' }),
  draft: (id, body) => apiMutate({ url: `/submissions/${id}/feedback-draft`, method: 'POST', body }),
}

/** GET /submissions/{id} — assignment (course, rubric), student, versions, rubric scores, grade. */
export function useSubmission(id, options = {}) {
  return useQuery({ queryKey: gradingKeys.submission(id), queryFn: ({ signal }) => gradingApi.submission(id, signal), enabled: Boolean(id), ...options })
}

/** GET /versions/{id}/text — `status` pending until extraction ran; refetch only on demand. */
export function useVersionText(versionId, options = {}) {
  return useQuery({ queryKey: gradingKeys.text(versionId), queryFn: ({ signal }) => gradingApi.text(versionId, signal), enabled: Boolean(versionId), staleTime: 5 * 60_000, ...options })
}

const merge = (old, fresh) => (old ? { ...old, ...fresh, assignment: old.assignment, student: old.student, versions: old.versions, current_version: old.current_version } : old)

/** PUT grade (optionally followed by release). Keeps the cached submission in step, then refreshes lists. */
export function useSaveGrade(submissionId, assignmentId) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ body, release }) => {
      const saved = await gradingApi.grade(submissionId, body)
      if (!release) return { saved, released: null }
      const released = await gradingApi.release(submissionId)
      return { saved, released }
    },
    onSuccess: ({ saved, released }) => {
      qc.setQueryData(gradingKeys.submission(submissionId), (old) => merge(old, released ? { ...saved, ...released, rubric_scores: saved.rubric_scores } : saved))
      invalidateAfterGrading(qc, assignmentId)
    },
  })
}

export function useReleaseGrade(submissionId, assignmentId) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => gradingApi.release(submissionId),
    onSuccess: (data) => {
      qc.setQueryData(gradingKeys.submission(submissionId), (old) => merge(old, { ...data, rubric_scores: old?.rubric_scores }))
      invalidateAfterGrading(qc, assignmentId)
    },
  })
}

export function useFeedbackDraft(submissionId) {
  return useMutation({ mutationFn: (body) => gradingApi.draft(submissionId, body) })
}
