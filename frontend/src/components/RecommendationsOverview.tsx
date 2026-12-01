import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLightbulb, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { useState } from 'react';

import { useRecommendations } from '../hooks/useRecommendations';
import { LoadingState } from './ui/LoadingState';
import { Notice, errorText, type NoticeState } from './ui/Notice';

const priorityLabels = { HIGH: 'Prioridad alta', MEDIUM: 'Prioridad media', LOW: 'Prioridad baja' } as const;

type Props = { homeId?: number | null; canManage?: boolean; canOperate?: boolean };

export function RecommendationsOverview({ homeId, canManage = true, canOperate = true }: Props) {
  const { items, loading, error, dismiss, apply } = useRecommendations(homeId, canOperate);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [busy, setBusy] = useState<number | null>(null);

  async function run(id: number, action: () => Promise<void>, success: string) {
    setBusy(id);
    try {
      await action();
      setNotice({ kind: 'success', message: success });
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudo actualizar la recomendación.') });
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="panel devices-panel recommendations-panel">
      <div className="panel-heading">
        <div><p className="eyebrow">EcoHome Insights</p><h3>Recomendaciones inteligentes</h3></div>
        <span className="device-count">{items.length}</span>
      </div>
      <p className="section-help">
        Se generan a partir de tus límites, dispositivos y modo de seguridad. Marcarlas como aplicadas solo las archiva: EcoHome no cambia la configuración por ti.
      </p>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <Notice notice={notice} onClose={() => setNotice(null)} />

      {loading ? <LoadingState label="Analizando tu hogar…" /> : items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><FontAwesomeIcon icon={faLightbulb} /></div>
          <strong>Sin recomendaciones pendientes</strong>
          <p>Tu hogar no requiere ajustes destacados en este momento.</p>
        </div>
      ) : (
        <div className="device-list">
          {items.slice(0, 5).map((item) => (
            <div className="device-row" key={item.id}>
              <div className="device-icon" title={priorityLabels[item.priority]}>
                <FontAwesomeIcon icon={item.priority === 'HIGH' ? faTriangleExclamation : faLightbulb} />
              </div>
              <div className="device-copy">
                <strong>{item.title}</strong>
                <span>
                  {priorityLabels[item.priority]} · {item.description}
                  {item.estimated_savings_percent ? ` · ahorro estimado ${item.estimated_savings_percent}%` : ''}
                </span>
              </div>
              {canManage && (
                <div className="hero-actions">
                  <button className="secondary-button" type="button" disabled={busy !== null}
                    onClick={() => void run(item.id, () => dismiss(item.id), 'Recomendación descartada.')}>Descartar</button>
                  <button className="primary-button" type="button" disabled={busy !== null}
                    onClick={() => void run(item.id, () => apply(item.id), 'Recomendación marcada como aplicada.')}>Marcar como aplicada</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
