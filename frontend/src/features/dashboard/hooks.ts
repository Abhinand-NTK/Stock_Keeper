import { useQuery } from '@tanstack/react-query'

import { dashboardApi, qk } from '../../api/endpoints'

export function useDashboard(enabled = true) {
  return useQuery({ queryKey: qk.dashboard, queryFn: dashboardApi.get, enabled, staleTime: 30_000 })
}
