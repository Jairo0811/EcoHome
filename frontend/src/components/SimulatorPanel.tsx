import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFlask } from '@fortawesome/free-solid-svg-icons';
import { useEffect, useState } from 'react';

import { api } from '../api/http';

type Props = {
  hasHome: boolean;
  homeId?: number | null;
  canManage?: boolean;
  onSimulated?: () => void;
};

const NO_HOME_MESSAGE = 'Necesitas un hogar configurado antes de ejecutar la simulación.';
const READY_MESSAGE = 'Listo para generar datos de prueba.';
const READ_ONLY_MESSAGE = 'Solo propietarios y administradores pueden ejecutar el simulador.';

export function SimulatorPanel({ hasHome, homeId, canManage = true, onSimulated }: Props) {
  const [status, setStatus] = useState(hasHome ? READY_MESSAGE : NO_HOME_MESSAGE);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    setStatus((current) => {
      if (!hasHome) return NO_HOME_MESSAGE;
      if (current === NO_HOME_MESSAGE) return READY_MESSAGE;
      return current;
    });
  }, [hasHome]);

  async function run() {
    if (!hasHome) return;
    setRunning(true);
    setStatus('Simulando…');
    try {
      const result = await api.runSimulation(10, homeId);
      setStatus(result.telemetryCreated > 0
        ? `${result.telemetryCreated} lecturas sintéticas generadas.`
        : 'No hay medidores de energía, agua, gas o termostatos en este hogar. Regístralos en Gestión → Dispositivos.');
      onSimulated?.();
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : 'La simulación falló.');
    } finally {
      setRunning(false);
    }
  }

  return (
    <article className="panel simulator-panel">
      <div className="simulator-copy">
        <div className="simulator-icon" aria-hidden="true"><FontAwesomeIcon icon={faFlask} /></div>
        <div>
          <p className="eyebrow">Laboratorio IoT</p>
          <h3>Simulador de telemetría</h3>
          <p className="subtitle" role="status" aria-live="polite">{hasHome && !canManage ? READ_ONLY_MESSAGE : status}</p>
        </div>
      </div>
      {canManage && (
        <button className="primary-button" type="button" disabled={!hasHome || running} onClick={() => void run()}>
          Simular 10 ciclos
        </button>
      )}
    </article>
  );
}
