import { useQuery } from '@tanstack/react-query';
import { api } from '../api';

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard-overview'],
    queryFn: ({ signal }) => api.dashboard.overview(signal),
  });
}

