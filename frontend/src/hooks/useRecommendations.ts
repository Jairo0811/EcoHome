import { useCallback } from 'react';

import { api } from '../api/http';
import type { Recommendation } from '../types/recommendations';
import { usePolling } from './usePolling';

/** Regenera recomendaciones solo si el rol puede operar (VIEWER solo consulta). */
export function useRecommendations(homeId?: number | null, canOperate = true) {
  const loader = useCallback(async () => {
    if (canOperate) await api.refreshRecommendations();
    return (await api.getRecommendations(homeId)).results;
  }, [homeId, canOperate]);
  const state = usePolling<Recommendation[]>(loader, null, 'No se pudieron cargar las recomendaciones.');

  async function dismiss(id: number) { await api.dismissRecommendation(id); await state.reload(); }
  async function apply(id: number) { await api.applyRecommendation(id); await state.reload(); }

  return { items: state.data ?? [], loading: state.loading, error: state.error, dismiss, apply };
}
