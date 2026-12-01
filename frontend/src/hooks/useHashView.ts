import { useCallback, useEffect, useState } from 'react';

import type { AppView } from '../components/Sidebar';

const MANAGE_HASH = '#/gestion';
const readView = (): AppView => (window.location.hash === MANAGE_HASH ? 'manage' : 'dashboard');

/** Vista actual sincronizada con el hash para que el botón «Atrás» funcione. */
export function useHashView(): [AppView, (view: AppView) => void] {
  const [view, setViewState] = useState<AppView>(readView);

  useEffect(() => {
    const onHashChange = () => setViewState(readView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const setView = useCallback((next: AppView) => {
    const hash = next === 'manage' ? MANAGE_HASH : '';
    if (window.location.hash !== hash) {
      window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
    }
    setViewState(next);
  }, []);

  return [view, setView];
}
