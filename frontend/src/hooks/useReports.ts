import { useCallback } from 'react';

import { api } from '../api/http';
import type { ReportOverview } from '../types/reports';
import { usePolling } from './usePolling';

export function useReports(homeId?: number | null, days = 30) {
  const loader = useCallback(() => api.getReportOverview(days, homeId), [homeId, days]);
  return usePolling<ReportOverview>(loader, 30000, 'No se pudo cargar el reporte.');
}
