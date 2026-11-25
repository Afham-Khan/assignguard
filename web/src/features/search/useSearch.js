import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { apiQuery } from '@/core/query'

export const MIN_QUERY = 2

export const searchKeys = { results: (q) => ['search', q] }

export function useDebouncedValue(value, delay = 200) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(id)
  }, [value, delay])
  return debounced
}

/**
 * GET /search?q= → { query, groups: [{ key, label, items: [{ id, title, subtitle, url }] }] }.
 * Debounced 200 ms; a superseded request is aborted (the query fn reads `signal`); the last results stay while typing.
 */
export function useSearch(query, { enabled = true } = {}) {
  const term = useDebouncedValue(query.trim(), 200)
  const active = enabled && term.length >= MIN_QUERY
  const q = useQuery({
    queryKey: searchKeys.results(term.toLowerCase()),
    queryFn: ({ signal }) => apiQuery({ url: '/search', params: { q: term }, signal }),
    enabled: active,
    placeholderData: keepPreviousData,
  })
  return { ...q, term, active, settled: query.trim() === term }
}
