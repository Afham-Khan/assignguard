import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { coursesApi } from '../coursesApi'
import { dashboardKeys } from '@/features/dashboard/hooks/useDashboard'

/** Query keys for the courses feature. Mutations invalidate the narrowest key that changed. */
export const courseKeys = {
  all: ['courses'],
  lists: () => ['courses', 'list'],
  terms: ['courses', 'terms'],
  list: (params) => ['courses', 'list', params],
  detail: (id) => ['courses', 'detail', String(id)],
  students: (id) => ['courses', 'detail', String(id), 'students'],
  studentList: (id, params) => ['courses', 'detail', String(id), 'students', params],
  announcements: (id) => ['courses', 'detail', String(id), 'announcements'],
  gradebook: (id) => ['courses', 'detail', String(id), 'gradebook'],
  references: (id) => ['courses', 'detail', String(id), 'references'],
}


const DASHBOARD_KEY = dashboardKeys.me

export function useCourses(params, options = {}) {
  return useQuery({
    queryKey: courseKeys.list(params),
    queryFn: ({ signal }) => coursesApi.list(params, signal),
    placeholderData: keepPreviousData,
    ...options,
  })
}

/** GET /courses/terms → distinct terms visible to the caller, newest first (filter options). */
export function useCourseTerms(options = {}) {
  return useQuery({ queryKey: courseKeys.terms, queryFn: ({ signal }) => coursesApi.terms(signal), staleTime: 5 * 60_000, ...options })
}

/** Term filter options from GET /courses/terms. */
export function useTermOptions() {
  const q = useCourseTerms()
  return useMemo(() => (q.data ?? []).map((t) => ({ value: t, label: t })), [q.data])
}

export function useCourse(id, options = {}) {
  return useQuery({ queryKey: courseKeys.detail(id), queryFn: ({ signal }) => coursesApi.get(id, signal), enabled: Boolean(id), ...options })
}

/** Writes the returned course into the detail cache and refreshes lists. */
const useCourseWrite = (mutationFn) => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (course) => {
      if (course?.id) qc.setQueryData(courseKeys.detail(course.id), (old) => ({ ...old, ...course }))
      qc.invalidateQueries({ queryKey: courseKeys.lists() })
      qc.invalidateQueries({ queryKey: courseKeys.terms, exact: true })
    },
  })
}

export const useCreateCourse = () => useCourseWrite((body) => coursesApi.create(body))
export const useUpdateCourse = (id) => useCourseWrite((body) => coursesApi.update(id, body))
export const useArchiveCourse = (id) => useCourseWrite((archive) => (archive ? coursesApi.archive(id) : coursesApi.unarchive(id)))
export const useRegenerateJoinCode = (id) => useCourseWrite(() => coursesApi.regenerateJoinCode(id))
export const useToggleJoin = (id) => useCourseWrite(() => coursesApi.toggleJoin(id))

export function useJoinCourse() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (code) => coursesApi.join(code),
    onSuccess: (course) => {
      if (course?.id) qc.setQueryData(courseKeys.detail(course.id), course)
      qc.invalidateQueries({ queryKey: courseKeys.lists() })
      qc.invalidateQueries({ queryKey: DASHBOARD_KEY })
    },
  })
}

// Students
export function useCourseStudents(id, params) {
  return useQuery({
    queryKey: courseKeys.studentList(id, params),
    queryFn: ({ signal }) => coursesApi.students(id, params, signal),
    placeholderData: keepPreviousData,
    enabled: Boolean(id),
  })
}

const useRosterWrite = (id, mutationFn) => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: courseKeys.students(id) })
      qc.invalidateQueries({ queryKey: courseKeys.gradebook(id) })
      qc.invalidateQueries({ queryKey: courseKeys.detail(id), exact: true })
      qc.invalidateQueries({ queryKey: courseKeys.lists() })
    },
  })
}

export const useAddStudents = (id) => useRosterWrite(id, (emails) => coursesApi.addStudents(id, emails))
export const useImportStudents = (id) => useRosterWrite(id, ({ file, onProgress }) => coursesApi.importStudents(id, file, onProgress))
export const useUnenrol = (id) => useRosterWrite(id, (studentId) => coursesApi.unenrol(id, studentId))

// Announcements (pinned first, newest next; 10 per page, "Show older" loads the next page)
export function useAnnouncements(id, options = {}) {
  return useInfiniteQuery({
    queryKey: courseKeys.announcements(id),
    queryFn: ({ pageParam, signal }) => coursesApi.announcements(id, { page: pageParam, per_page: 10 }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last?.meta && last.meta.current_page < last.meta.last_page ? last.meta.current_page + 1 : undefined),
    enabled: Boolean(id),
    ...options,
  })
}

const useAnnouncementWrite = (id, mutationFn) => {
  const qc = useQueryClient()
  return useMutation({ mutationFn, onSuccess: () => qc.invalidateQueries({ queryKey: courseKeys.announcements(id) }) })
}

export const useSaveAnnouncement = (id) =>
  useAnnouncementWrite(id, ({ announcementId, ...body }) => (announcementId ? coursesApi.updateAnnouncement(announcementId, body) : coursesApi.createAnnouncement(id, body)))
export const useDeleteAnnouncement = (id) => useAnnouncementWrite(id, (announcementId) => coursesApi.deleteAnnouncement(announcementId))

// Gradebook
export function useGradebook(id) {
  return useQuery({ queryKey: courseKeys.gradebook(id), queryFn: ({ signal }) => coursesApi.gradebook(id, signal), enabled: Boolean(id) })
}

// Reference documents
export function useReferences(id) {
  return useQuery({
    queryKey: courseKeys.references(id),
    queryFn: ({ signal }) => coursesApi.references(id, signal),
    enabled: Boolean(id),
    // poll quietly while a document is still being processed
    refetchInterval: (q) => (Array.isArray(q.state.data) && q.state.data.some((r) => r.status === 'pending' || r.status === 'processing') ? 5000 : false),
  })
}

export function useUploadReference(id) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ onProgress, ...fields }) => coursesApi.uploadReference(id, fields, onProgress),
    onSuccess: () => qc.invalidateQueries({ queryKey: courseKeys.references(id) }),
  })
}

export function useDeleteReference(id) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (referenceId) => coursesApi.deleteReference(referenceId),
    onMutate: async (referenceId) => {
      await qc.cancelQueries({ queryKey: courseKeys.references(id) })
      const prev = qc.getQueryData(courseKeys.references(id))
      qc.setQueryData(courseKeys.references(id), (old) => (Array.isArray(old) ? old.filter((r) => r.id !== referenceId) : old))
      return { prev }
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(courseKeys.references(id), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: courseKeys.references(id) }),
  })
}
