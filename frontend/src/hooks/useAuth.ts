import { useCallback, useEffect, useState } from 'react';

import { api, onSessionEnded, tokenStore } from '../api/http';
import { REFRESH_KEY, SESSION_EXPIRED_MESSAGE } from '../api/client';
import type { AuthUser } from '../types/auth';

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadUser = useCallback(async () => {
    if (!tokenStore.getAccess() && !tokenStore.getRefresh()) {
      setLoading(false);
      return;
    }
    try {
      setUser(await api.getMe());
    } catch {
      // getMe ya intentó renovar la sesión; si falla, se vuelve al login.
      tokenStore.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadUser(); }, [loadUser]);

  useEffect(() => onSessionEnded((reason) => {
    setUser(null);
    setError(reason === 'expired' ? SESSION_EXPIRED_MESSAGE : null);
  }), []);

  // Cerrar sesión en una pestaña la cierra en las demás.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === REFRESH_KEY && event.newValue === null) setUser(null);
      if (event.key === null) setUser(null);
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
    setUser(null);
    setError(null);
  }

  return { user, loading, error, login, register, logout };
}
