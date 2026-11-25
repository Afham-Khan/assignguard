import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '@/core/auth'
import { apiMutate, apiQuery } from '@/core/query'

export const notificationKeys = {
  all: ['notifications'],
  list: (params) => ['notifications', 'list', params],
  latest: ['notifications', 'latest'],
}

/** Keep the topbar bell (authKeys.me.unread_notifications) in step with what the API just told us. */
const setUnread = (qc, count) => {
  const n = Number(count)
  if (!Number.isFinite(n)) return
  qc.setQueryData(authKeys.me, (prev) => (prev && prev.unread_notifications !== n ? { ...prev, unread_notifications: n } : prev))
}

const fetchPage = (qc, params, signal) =>
  apiQuery({ url: '/me/notifications', params, signal }, { withMeta: true }).then((res) => {
    setUnread(qc, res.meta?.unread_count)
    return res
  })

/** GET /me/notifications?page&per_page&unread → { data: [...], meta: { …, unread_count } } */
export function useNotifications({ page = 1, perPage = 25, unread = false } = {}) {
  const qc = useQueryClient()
  const params = { page, per_page: perPage, unread: unread || undefined }
  return useQuery({
    queryKey: notificationKeys.list(params),
    queryFn: ({ signal }) => fetchPage(qc, params, signal),
    placeholderData: keepPreviousData,
  })
}

/** The bell popover: newest few, fetched only while it is open. The API's smallest page is 10, so we slice. */
export function useLatestNotifications({ enabled, limit = 6 }) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: notificationKeys.latest,
    queryFn: ({ signal }) => fetchPage(qc, { per_page: 10 }, signal),
    select: (res) => ({ ...res, data: res.data.slice(0, limit) }),
    enabled,
    staleTime: 30_000,
  })
}

const markLocal = (qc, ids) => {
  const now = new Date().toISOString()
  const hit = ids ? new Set(ids) : null
  qc.setQueriesData({ queryKey: notificationKeys.all }, (prev) => {
    if (!prev?.data) return prev
    return { ...prev, data: prev.data.map((n) => (!n.read_at && (!hit || hit.has(n.id)) ? { ...n, read_at: now } : n)) }
  })
}

/**
 * POST /me/notifications/read  { ids: [...] } or { all: true } → { marked, unread_count }.
 * Optimistic: rows turn read and the bell count drops at once; the server's count wins when it answers.
 */
export function useMarkNotificationsRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ ids, all }) => apiMutate({ url: '/me/notifications/read', method: 'POST', body: all ? { all: true } : { ids } }),
    onMutate: async ({ ids, all }) => {
      await qc.cancelQueries({ queryKey: notificationKeys.all })
      const me = qc.getQueryData(authKeys.me)
      markLocal(qc, all ? null : ids)
      if (me) setUnread(qc, all ? 0 : Math.max(0, (me.unread_notifications ?? 0) - (ids?.length ?? 0)))
      return { unread: me?.unread_notifications }
    },
    onSuccess: (res) => setUnread(qc, res?.unread_count),
    onError: (_, __, ctx) => {
      if (ctx?.unread !== undefined) setUnread(qc, ctx.unread)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: notificationKeys.all }),
  })
}
