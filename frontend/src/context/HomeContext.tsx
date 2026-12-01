import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api } from '../api/http';
import type { Home, HomePermissions } from '../types/homes';

const ACTIVE_HOME_KEY = 'ecohome.activeHome';
const NO_PERMISSIONS: HomePermissions = { manage: false, operate: false, delete: false };

type HomeContextValue = {
  homes: Home[];
  activeHome: Home | null;
  activeHomeId: number | null;
  permissions: HomePermissions;
  loading: boolean;
  error: string | null;
  selectHome: (id: number) => void;
  reload: () => Promise<Home[]>;
};

const HomeContext = createContext<HomeContextValue | null>(null);

function readStoredHome(): number | null {
  const value = Number(localStorage.getItem(ACTIVE_HOME_KEY));
  return Number.isInteger(value) && value > 0 ? value : null;
}

export function HomeProvider({ children }: { children: ReactNode }) {
  const [homes, setHomes] = useState<Home[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(readStoredHome);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const data = await api.listHomes();
      setHomes(data);
      setError(null);
      return data;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los hogares.');
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const activeHome = homes.find((home) => home.id === selectedId) ?? homes[0] ?? null;

  const selectHome = useCallback((id: number) => {
    setSelectedId(id);
    localStorage.setItem(ACTIVE_HOME_KEY, String(id));
  }, []);

  const value = useMemo<HomeContextValue>(() => ({
    homes,
    activeHome,
    activeHomeId: activeHome?.id ?? null,
    permissions: activeHome?.permissions ?? NO_PERMISSIONS,
    loading,
    error,
    selectHome,
    reload,
  }), [homes, activeHome, loading, error, selectHome, reload]);

  return <HomeContext.Provider value={value}>{children}</HomeContext.Provider>;
}

export function useHomes(): HomeContextValue {
  const value = useContext(HomeContext);
  if (!value) throw new Error('useHomes debe usarse dentro de HomeProvider');
  return value;
}

export const roleLabels: Record<string, string> = {
  OWNER: 'Propietario',
  ADMIN: 'Administrador',
  MEMBER: 'Miembro',
  VIEWER: 'Solo lectura',
};
