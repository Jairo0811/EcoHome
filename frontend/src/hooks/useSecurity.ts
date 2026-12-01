import { useCallback } from 'react';

import { api } from '../api/http';
import type { SecurityEvent, SecurityMode, SecurityState } from '../types/security';
import { usePolling } from './usePolling';

export function useSecurity(homeId?: number | null) {
  const loader = useCallback(async () => {
    const [states, events] = await Promise.all([api.getSecurityStates(), api.getSecurityEvents(homeId)]);
    return { states: homeId ? states.filter((state) => state.home === homeId) : states, events: events.results };
  }, [homeId]);
  const state = usePolling<{ states: SecurityState[]; events: SecurityEvent[] }>(loader, 10000, 'No se pudo cargar seguridad.');

  async function setMode(home: number, mode: SecurityMode) {
    await api.setSecurityMode(home, mode);
    await state.reload();
  }

  return { states: state.data?.states ?? [], events: state.data?.events ?? [], loading: state.loading, error: state.error, setMode };
}
