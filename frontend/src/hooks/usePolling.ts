import { useCallback, useEffect, useRef, useState } from 'react';

export type AsyncState<T> = { data: T | null; loading: boolean; error: string | null; reload: () => Promise<void> };

/**
 * Carga datos y los refresca periódicamente. Mantiene los últimos datos válidos
 * si una actualización falla y no refresca mientras la pestaña está oculta.
 */
export function usePolling<T>(loader: () => Promise<T>, intervalMs: number | null, fallbackError: string): AsyncState<T> {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null }>({ data: null, loading: true, error: null });
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const generation = useRef(0);

  const reload = useCallback(async () => {
    const current = generation.current;
    try {
      const data = await loaderRef.current();
      if (current === generation.current) setState({ data, loading: false, error: null });
    } catch (cause) {
      if (current === generation.current) {
        setState((previous) => ({ data: previous.data, loading: false, error: cause instanceof Error ? cause.message : fallbackError }));
      }
    }
  }, [fallbackError]);

  useEffect(() => {
    generation.current += 1;
    setState({ data: null, loading: true, error: null });
    void reload();
    if (!intervalMs) return () => { generation.current += 1; };
    const timer = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void reload();
    }, intervalMs);
    return () => { generation.current += 1; window.clearInterval(timer); };
    // El loader cambia con sus dependencias; las expresamos con `deps` en cada hook.
  }, [reload, intervalMs, loader]);

  return { ...state, reload };
}
