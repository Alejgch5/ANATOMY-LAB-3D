import { useQuery } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { unwrap } from '../../services/http';
import { useSessionStore } from '../../stores/session';

export const progressKeys = { dashboard: ['progress', 'dashboard'] as const };

export function useDashboard() {
  const authenticated = useSessionStore((state) => state.status === 'authenticated');
  return useQuery({
    queryKey: progressKeys.dashboard,
    queryFn: () => unwrap(apiClient.GET('/api/v1/progress/dashboard/')),
    enabled: authenticated,
  });
}
