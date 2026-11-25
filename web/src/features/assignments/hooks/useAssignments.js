import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiQuery } from '@/core/query'

/** Query keys for assignments. `course` lists are per course + params; `detail` is one assignment. */
export const assignmentKeys = {
  all: ['assignments'],
  courseLists: () => ['assignments', 'course'],
  course: (courseId, params) => ['assignments', 'course', String(courseId), params],
  detail: (id) => ['assignments', 'detail', String(id)],
}

export const assignmentsApi = {
  forCourse: (courseId, params, signal) => apiQuery({ url: `/courses/${courseId}/assignments`, params, signal }, { withMeta: true }),
  get: (id, signal) => apiQuery({ url: `/assignments/${id}`, signal }),
}

/** One course's assignments (teacher: with progress counts; student: with my_submission). */
export function useCourseAssignments(courseId, params, options = {}) {
  return useQuery({
    queryKey: assignmentKeys.course(courseId, params),
    queryFn: ({ signal }) => assignmentsApi.forCourse(courseId, params, signal),
    placeholderData: keepPreviousData,
    enabled: Boolean(courseId),
    ...options,
  })
}

export function useAssignment(id, options = {}) {
  return useQuery({ queryKey: assignmentKeys.detail(id), queryFn: ({ signal }) => assignmentsApi.get(id, signal), enabled: Boolean(id), ...options })
}

export const ALL_ASSIGNMENTS = { per_page: 100 }
