import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';

export function useJobs(page, filters) {
  // Keep parameter building close to query usage so future filter additions
  // only need one edit location.
  const jobsParams = useMemo(() => {
    const params = { page, limit: 20 };
    if (filters.keyword) params.keyword = filters.keyword;
    if (filters.location) params.location = filters.location;
    if (filters.minLpa) params.minLpa = filters.minLpa;
    if (filters.maxLpa) params.maxLpa = filters.maxLpa;
    if (filters.fresherOnly) params.fresherOnly = 1;
    if (filters.excludeInternships) params.excludeInternships = 1;
    if (filters.status) params.status = filters.status;
    if (filters.grades?.length > 0) params.grade = filters.grades;
    if (filters.traffic?.length > 0) params.traffic = filters.traffic;
    if (filters.portals?.length > 0) params.portal = filters.portals;
    return params;
  }, [page, filters]);

  return useQuery({
    queryKey: ['jobs-list', page, filters],
    queryFn: ({ signal }) => api.jobs.list(jobsParams, signal),
    placeholderData: (previousData) => previousData,
  });
}

