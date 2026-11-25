import { useQuery } from '@tanstack/react-query'
import { apiQuery } from '@/core/query'

export const dashboardKeys = { me: ['me', 'dashboard'] }

/** GET /me/dashboard — role-shaped payload (DashboardService). An empty payload means "not built yet": callers derive. */
export function useDashboard(options = {}) {
  return useQuery({ queryKey: dashboardKeys.me, queryFn: ({ signal }) => apiQuery({ url: '/me/dashboard', signal }), ...options })
}
