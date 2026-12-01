import { useCallback, useEffect, useState } from 'react';

import { api, ApiError, onSessionEnded, tokenStore } from '../api/http';
import { REFRESH_KEY, SESSION_EXPIRED_MESSAGE } from '../api/client';
import type { AuthUser } from '../types/auth';

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [restoreError, setRestoreError] = useState<string | null>(null);

  const loadUser = useCallback(async () => {
    setLoading(true);
    setRestoreError(null);
    if (!tokenStore.getAccess() && !tokenStore.getRefresh()) {
      setLoading(false);
      return;
    }
    try {
      setUser(await api.getMe());
    } catch (cause) {
      setUser(null);
      if ((tokenStore.getAccess() || tokenStore.getRefresh()) && !(cause instanceof ApiError && cause.status === 401)) {
        setRestoreError(cause instanceof Error ? cause.message : 'No se pudo restaurar la sesión.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadUser(); }, [loadUser]);

  useEffect(() => onSessionEnded((reason) => {
    setUser(null);
    setRestoreError(null);
    setError(reason === 'expired' ? SESSION_EXPIRED_MESSAGE : null);
  }), []);

  // Cerrar sesión en una pestaña la cierra en las demás.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if ((event.key === REFRESH_KEY && event.newValue === null) || event.key === null) {
        setUser(null);
        setRestoreError(null);
      }
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  async function login(username: string, password: string) {
    setError(null);
    try {
      const tokens = await api.login(username, password);
      tokenStore.set(tokens);
      setUser(await api.getMe());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo iniciar sesión.');
      throw cause;
    }
  }

  async function register(payload: { username: string; email: string; password: string }) {
    setError(null);
    try {
      await api.register(payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear la cuenta.');
      throw cause;
    }
    await login(payload.username, payload.password);
  }

  async function logout() {
    await api.logout();
  }

  return { user, loading, error, restoreError, retrySession: loadUser, login, register, logout };
}
