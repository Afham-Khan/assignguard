import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiMutate, apiQuery } from '@/core/query'
import { teacherAssignmentKeys } from '@/features/assignments/hooks/useTeacherAssignment'
import { dashboardKeys } from '@/features/dashboard/hooks/useDashboard'

/** Query keys for similarity. `assignment(id)` covers every pairs page of one assignment (summary rides in its meta). */
export const similarityKeys = {
  all: ['similarity'],
  assignment: (id) => ['similarity', 'assignment', String(id)],
  pairs: (id, params) => ['similarity', 'assignment', String(id), params],
  match: (id) => ['similarity', 'match', String(id)],
  queues: () => ['similarity', 'queue'],
  queue: (params) => ['similarity', 'queue', params],
}

export const similarityApi = {
  pairs: (assignmentId, params, signal) => apiQuery({ url: `/assignments/${assignmentId}/similarity`, params, signal }, { withMeta: true }),
  match: (id, signal) => apiQuery({ url: `/similarity/${id}`, signal }),
  review: (id, body) => apiMutate({ url: `/similarity/${id}/review`, method: 'PUT', body }),
  recheck: (assignmentId) => apiMutate({ url: `/assignments/${assignmentId}/similarity/recheck`, method: 'POST' }),
  queue: (params, signal) => apiQuery({ url: '/review-queue', params, signal }, { withMeta: true }),
}

/** Pairs (data) + { summary, distribution, assignment } (meta) for one assignment. */
export function useSimilarityPairs(assignmentId, params, options = {}) {
  return useQuery({
    queryKey: similarityKeys.pairs(assignmentId, params),
    queryFn: ({ signal }) => similarityApi.pairs(assignmentId, params, signal),
    placeholderData: keepPreviousData,
    enabled: Boolean(assignmentId),
    ...options,
  })
}

/** Both texts + passages. Texts can be large: kept for 10 minutes, never refetched behind the reader. */
export function useMatch(id, options = {}) {
  return useQuery({ queryKey: similarityKeys.match(id), queryFn: ({ signal }) => similarityApi.match(id, signal), enabled: Boolean(id), staleTime: 60_000, ...options })
}

export function useReviewQueue(params, options = {}) {
  return useQuery({ queryKey: similarityKeys.queue(params), queryFn: ({ signal }) => similarityApi.queue(params, signal), placeholderData: keepPreviousData, ...options })
}

/** PUT similarity/{id}/review { status, note }. The match keeps its texts; review fields are merged in. */
export function useReviewMatch(matchId) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body) => similarityApi.review(matchId, body),
    onSuccess: (data, body) => {
      // The PUT answers the match without history: prepend this decision (same shape as GET history[]).
      qc.setQueryData(similarityKeys.match(matchId), (old) =>
        old
          ? {
              ...old,
              review_status: data.review_status,
              review_note: data.review_note,
              reviewer: data.reviewer,
              reviewed_at: data.reviewed_at,
              history: [
                { status: data.review_status, from: old.review_status, note: body?.note ?? null, reviewer: data.reviewer ? { id: data.reviewer.id, name: data.reviewer.name } : null, at: data.reviewed_at },
                ...(old.history ?? []),
              ],
            }
          : old,
      )
      const assignmentId = data.assignment_id
      if (assignmentId) {
        qc.invalidateQueries({ queryKey: similarityKeys.assignment(assignmentId) })
        qc.invalidateQueries({ queryKey: teacherAssignmentKeys.rosters(assignmentId) })
        qc.invalidateQueries({ queryKey: teacherAssignmentKeys.stats(assignmentId) })
      }
      qc.invalidateQueries({ queryKey: similarityKeys.queues() })
      qc.invalidateQueries({ queryKey: dashboardKeys.me })
    },
  })
}

/** POST …/similarity/recheck → 202. Results arrive from the queue worker; the summary is refetched once after a pause. */
export function useRecheck(assignmentId) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => similarityApi.recheck(assignmentId),
    onSuccess: () => {
      window.setTimeout(() => {
        qc.invalidateQueries({ queryKey: similarityKeys.assignment(assignmentId) })
        qc.invalidateQueries({ queryKey: teacherAssignmentKeys.rosters(assignmentId) })
        qc.invalidateQueries({ queryKey: teacherAssignmentKeys.stats(assignmentId) })
      }, 8000)
    },
  })
}
