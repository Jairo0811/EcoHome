import { useCallback } from 'react';

import { api } from '../api/http';
import type { DashboardSummary } from '../types/dashboard';
import { usePolling } from './usePolling';

export function useDashboard(homeId?: number | null) {
  const loader = useCallback(() => api.getDashboardSummary(homeId), [homeId]);
  return usePolling<DashboardSummary>(loader, 5000, 'No se pudo conectar con la API.');
}
