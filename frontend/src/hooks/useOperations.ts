import { useCallback } from 'react';

import { api } from '../api/http';
import type { Alert, AutomationRule } from '../types/automation';
import { usePolling } from './usePolling';

export function useOperations(homeId?: number | null) {
  const loader = useCallback(async () => {
    const [alerts, rules] = await Promise.all([api.getAlerts(homeId), api.getAutomationRules(homeId)]);
    return { alerts: alerts.results, rules: rules.results };
  }, [homeId]);
  const state = usePolling<{ alerts: Alert[]; rules: AutomationRule[] }>(loader, 10000, 'No se pudieron cargar alertas y automatizaciones.');

  async function resolve(id: number) { await api.resolveAlert(id); await state.reload(); }
  async function execute(id: number) { await api.executeAutomation(id); await state.reload(); }
  async function toggle(id: number, enabled: boolean) { await api.setAutomationEnabled(id, enabled); await state.reload(); }

  return {
    alerts: state.data?.alerts ?? [],
    rules: state.data?.rules ?? [],
    loading: state.loading,
    error: state.error,
    resolve,
    execute,
    toggle,
  };
}
