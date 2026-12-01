import { useCallback } from 'react';

import { api } from '../api/http';
import type { ResourceSummary } from '../types/resources';
import { usePolling } from './usePolling';

export type ResourceRange = 'day' | 'week' | 'month';

export function useResources(homeId?: number | null, range: ResourceRange = 'day') {
  const loader = useCallback(() => api.getResourceSummary(range, homeId), [homeId, range]);
  return usePolling<ResourceSummary>(loader, 10000, 'No se pudo cargar el consumo.');
}
