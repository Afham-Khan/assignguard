import { useQuery } from '@tanstack/react-query'
import { apiQuery } from './query'

export const appConfigKeys = { config: ['app-config'] }

/**
 * GET /app-config (public) → { app_name, institution_name, ai_available, max_upload_mb, default_max_file_mb,
 * default_allowed_extensions, supported_extensions, display_timezone }. Fetched once per page load.
 *   const { config } = useAppConfig()
 */
export function useAppConfig(options = {}) {
  const query = useQuery({
    queryKey: appConfigKeys.config,
    queryFn: ({ signal }) => apiQuery({ url: '/app-config', signal }),
    staleTime: Infinity,
    gcTime: Infinity,
    ...options,
  })
  return { ...query, config: query.data ?? null }
}
