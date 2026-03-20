import { useQuery } from '@tanstack/react-query';
import { api } from '../api';

export function useApplicationsOverview() {
  return useQuery({
    queryKey: ['applications-overview'],
    queryFn: async ({ signal }) => {
      const [apps, analyticsData] = await Promise.all([
        api.applications.list({}, signal),
        api.analytics.get(signal),
      ]);
      return { applications: apps || [], analytics: analyticsData || null };
    },
  });
}

