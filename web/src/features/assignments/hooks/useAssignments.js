import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { apiQuery } from '@/core/query'
import { useCourses } from '@/features/courses/hooks/useCourses'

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

export const ALL_COURSES = { per_page: 100 }
export const ALL_ASSIGNMENTS = { per_page: 100 }

/**
 * Student: every visible assignment across enrolled (active) courses, each with `course` and `my_submission`.
 * Built from GET /courses + GET /courses/{id}/assignments (no dedicated endpoint). The same keys feed the course
 * pages, so opening a course afterwards is instant.
 */
export function useStudentAssignments({ enabled = true } = {}) {
  const courses = useCourses(ALL_COURSES, { enabled })
  const list = courses.data?.data ?? []
  const results = useQueries({
    queries: list.map((c) => ({
      queryKey: assignmentKeys.course(c.id, ALL_ASSIGNMENTS),
      queryFn: ({ signal }) => assignmentsApi.forCourse(c.id, ALL_ASSIGNMENTS, signal),
      enabled,
    })),
  })
  const stamp = results.map((r) => r.dataUpdatedAt).join(',')
  const assignments = useMemo(() => {
    const out = []
    results.forEach((r, i) => (r.data?.data ?? []).forEach((a) => out.push({ ...a, course: list[i] })))
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp, courses.dataUpdatedAt])

  const failed = courses.error ?? results.find((r) => r.error)?.error ?? null
  return {
    courses: list,
    assignments,
    isPending: courses.isPending || results.some((r) => r.isPending),
    isFetching: courses.isFetching || results.some((r) => r.isFetching),
    error: failed,
    refetch: () => {
      courses.refetch()
      results.forEach((r) => r.refetch())
    },
  }
}
