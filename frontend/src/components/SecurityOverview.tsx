import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLock, faShieldHalved, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { useState } from 'react';

import { useSecurity } from '../hooks/useSecurity';
import type { SecurityMode } from '../types/security';
import { LoadingState } from './ui/LoadingState';
import { Notice, errorText, type NoticeState } from './ui/Notice';

const modeLabels: Record<SecurityMode, string> = {
  DISARMED: 'Desarmado',
  HOME: 'En casa',
  AWAY: 'Fuera',
};

const modeButtons: Array<{ mode: SecurityMode; label: string }> = [
  { mode: 'DISARMED', label: 'Desarmar' },
  { mode: 'HOME', label: 'En casa' },
  { mode: 'AWAY', label: 'Fuera' },
];

type Props = { homeId?: number | null; canManage?: boolean };

export function SecurityOverview({ homeId, canManage = true }: Props) {
  const { states, events, loading, error, setMode } = useSecurity(homeId);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [pending, setPending] = useState<SecurityMode | null>(null);
  const state = states[0];

  async function changeMode(home: number, mode: SecurityMode) {
    setPending(mode);
    try {
      await setMode(home, mode);
      setNotice({ kind: 'success', message: `Modo de seguridad: ${modeLabels[mode]}.` });
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudo cambiar el modo de seguridad.') });
    } finally {
      setPending(null);
    }
  }

  return (
    <article className="panel devices-panel" id="seguridad">
      <div className="panel-heading">
        <div><p className="eyebrow">Seguridad inteligente</p><h3>Protección del hogar</h3></div>
        <span className={`period-chip security-mode security-${state?.mode.toLowerCase() ?? 'none'}`} aria-live="polite">
          {state ? modeLabels[state.mode] : 'SIN CONFIGURAR'}
        </span>
      </div>

      {state && canManage && (
        <div className="hero-actions security-actions" role="group" aria-label="Modo de seguridad">
          {modeButtons.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              className={state.mode === mode ? 'primary-button' : 'secondary-button'}
              aria-pressed={state.mode === mode}
              disabled={pending !== null}
              onClick={() => void changeMode(state.home, mode)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {state && !canManage && (
        <p className="readonly-note"><FontAwesomeIcon icon={faLock} /> Solo propietarios y administradores pueden cambiar el modo.</p>
      )}

      <Notice notice={notice} onClose={() => setNotice(null)} />
      {error && <p className="inline-error" role="alert">{error}</p>}

      <div className="device-list">
        {loading && events.length === 0 ? <LoadingState label="Cargando eventos…" /> : null}
        {events.slice(0, 5).map((event) => (
          <div className="device-row" key={event.id}>
            <div className="device-icon">
              <FontAwesomeIcon icon={event.severity === 'CRITICAL' ? faTriangleExclamation : faShieldHalved} />
            </div>
            <div className="device-copy">
              <strong>{event.event_type}</strong>
              <span>{event.device_name ?? 'Sistema'} · {event.message || new Date(event.occurred_at).toLocaleString('es-DO')}</span>
            </div>
          </div>
        ))}
        {!loading && events.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon"><FontAwesomeIcon icon={faShieldHalved} /></div>
            <strong>Sin incidentes recientes</strong>
            <p>Los eventos de cámaras y sensores aparecerán aquí.</p>
          </div>
        )}
      </div>
    </article>
  );
}
