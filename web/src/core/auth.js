import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiRequest } from './http'
import { ApiError } from './query'

/**
 * Session (Sanctum SPA cookie). The signed-in user is the `authKeys.me` query:
 *   const { user, isLoading } = useMe()
 * GET /auth/me answers the user (optionally wrapped as { user, unread_notifications }). 401 → user = null.
 */
export const authKeys = {
  me: ['auth', 'me'],
}

export const ROLES = { admin: 'admin', teacher: 'teacher', student: 'student' }

/** Accepts `data` = user, or `{ user, unread_notifications }`. */
export const normaliseMe = (data) => {
  if (!data) return null
  const user = data.user ?? data
  if (!user || typeof user !== 'object' || !user.id) return null
  const unread = data.unread_notifications ?? data.unread_notifications_count ?? user.unread_notifications ?? user.unread_notifications_count ?? 0
  return { ...user, unread_notifications: Number(unread) || 0 }
}

export const fetchMe = async ({ signal } = {}) => {
  const res = await apiRequest({ url: '/auth/me', signal, redirectOn401: false })
  if (res.status === 401) return null
  if (!res.ok) throw new ApiError(res)
  return normaliseMe(res.data)
}

export function useMe(options = {}) {
  const query = useQuery({ queryKey: authKeys.me, queryFn: fetchMe, staleTime: 60_000, ...options })
  return { ...query, user: query.data ?? null }
}

export const hasRole = (user, ...roles) => Boolean(user && roles.includes(user.role))
export const isAdmin = (user) => hasRole(user, 'admin')
export const isTeacher = (user) => hasRole(user, 'teacher')
export const isStudent = (user) => hasRole(user, 'student')

/** Where a user lands after sign-in or on "/". */
export const homeFor = (user) => (isAdmin(user) ? '/admin' : '/dashboard')

/** Only same-app paths are allowed as ?next= (no open redirects). */
export const safeNext = (next) => (next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : null)

const authMutation = (url) =>
  async function run(body) {
    const res = await apiRequest({ url, method: 'POST', body, redirectOn401: false })
    if (!res.ok) throw new ApiError(res)
    return res
  }

/** POST /auth/login { email, password, remember }. On success the me query is filled (or refetched). */
export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: authMutation('/auth/login'),
    onSuccess: async (res) => {
      signedOut = false
      const me = normaliseMe(res.data)
      if (me) qc.setQueryData(authKeys.me, me)
      else await qc.fetchQuery({ queryKey: authKeys.me, queryFn: fetchMe })
    },
  })
}

/** POST /auth/register { name, email, student_no, password, password_confirmation, join_code? }. */
export function useRegister() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: authMutation('/auth/register'),
    onSuccess: async (res) => {
      signedOut = false
      const me = normaliseMe(res.data)
      if (me) qc.setQueryData(authKeys.me, me)
      else await qc.fetchQuery({ queryKey: authKeys.me, queryFn: fetchMe })
    },
  })
}

/** POST /auth/forgot-password { email } */
export const useForgotPassword = () => useMutation({ mutationFn: authMutation('/auth/forgot-password') })

/** POST /auth/reset-password { token, email, password, password_confirmation } */
export const useResetPassword = () => useMutation({ mutationFn: authMutation('/auth/reset-password') })

/** POST /auth/logout, then forget every cached response (another account may sign in next). */
/** Set during an explicit sign-out so the auth guard sends people to a clean /login (no ?next= of the previous user's page). */
let signedOut = false
export const wasSignedOut = () => signedOut

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiRequest({ url: '/auth/logout', method: 'POST', redirectOn401: false }),
    onSettled: () => {
      signedOut = true
      toast.success('Signed out')
      qc.cancelQueries()
      qc.setQueryData(authKeys.me, null)
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' })
    },
  })
}
