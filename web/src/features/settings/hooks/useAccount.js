import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '@/core/auth'
import { apiMutate, apiQuery } from '@/core/query'

export const accountKeys = {
  sessions: ['account', 'sessions'],
}

/** PUT /me/profile { name, email, department }. Merges the answer into the me cache (keeps the unread count; no refetch). */
export function useUpdateProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body) => apiMutate({ url: '/me/profile', method: 'PUT', body }),
    onSuccess: (user) => {
      if (user) qc.setQueryData(authKeys.me, (prev) => (prev ? { ...prev, ...user } : prev))
    },
  })
}

/** PUT /me/password { current_password, password, password_confirmation } → { sessions_revoked }. */
export function useChangePassword() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body) => apiMutate({ url: '/me/password', method: 'PUT', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: accountKeys.sessions, exact: true }),
  })
}

/** GET /me/sessions → [{ id, ip_address, browser, os, device, label, last_activity, is_current }] (current first). */
export const useSessions = () =>
  useQuery({
    queryKey: accountKeys.sessions,
    queryFn: ({ signal }) => apiQuery({ url: '/me/sessions', signal }),
  })

const dropSessions = (qc, keep) => qc.setQueryData(accountKeys.sessions, (prev) => (Array.isArray(prev) ? prev.filter(keep) : prev))

/** DELETE /me/sessions/{id} */
export function useRevokeSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id) => apiMutate({ url: `/me/sessions/${encodeURIComponent(id)}`, method: 'DELETE' }),
    onSuccess: (_, id) => dropSessions(qc, (s) => s.id !== id),
    onError: () => qc.invalidateQueries({ queryKey: accountKeys.sessions, exact: true }),
  })
}

/** DELETE /me/sessions (every session except this one) → { sessions_revoked }. */
export function useRevokeOtherSessions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiMutate({ url: '/me/sessions', method: 'DELETE' }),
    onSuccess: () => dropSessions(qc, (s) => s.is_current),
  })
}
