import { QueryClient } from '@tanstack/react-query'
import { apiRequest } from './http'

/** Thrown only inside TanStack Query functions (via `unwrap` / `apiQuery`), never by apiRequest. */
export class ApiError extends Error {
  constructor(res) {
    super(res?.message || 'Something went wrong.')
    this.name = 'ApiError'
    this.status = res?.status ?? 0
    this.code = res?.code
    this.errors = res?.errors
    this.data = res?.data ?? null
  }
}

/**
 * For query functions: resolve the payload or throw ApiError so the query lands in its error state.
 *   queryFn: ({ signal }) => apiRequest({ url: `/courses/${id}`, signal }).then(unwrap)
 * `{ withMeta: true }` returns `{ data, meta }` for paginated lists.
 */
export const unwrap = (res, { withMeta = false } = {}) => {
  if (!res.ok) throw new ApiError(res)
  return withMeta ? { data: res.data ?? [], meta: res.meta } : res.data
}

/** Shorthand: `queryFn: ({ signal }) => apiQuery({ url: '/courses', params, signal }, { withMeta: true })` */
export const apiQuery = async (opts, unwrapOpts) => unwrap(await apiRequest(opts), unwrapOpts)

/** For mutations: same contract as unwrap — throws ApiError (with `.errors` for 422 mapping). */
export const apiMutate = apiQuery

// ARCHITECTURE §8: staleTime 30s, no refetch on focus, retries only for network / 5xx.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status > 0 && error.status < 500) return false
        return failureCount < 2
      },
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    },
    mutations: { retry: false },
  },
})

/** Message for an error coming out of useQuery / useMutation. */
export const errorMessage = (error, fallback = 'Something went wrong. Try again.') => error?.message || fallback
