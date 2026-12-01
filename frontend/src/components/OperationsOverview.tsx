import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck, faGear, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { useState } from 'react';

import { useOperations } from '../hooks/useOperations';
import type { AutomationRule } from '../types/automation';
import { LoadingState } from './ui/LoadingState';
import { Notice, errorText, type NoticeState } from './ui/Notice';

const triggerLabels: Record<string, string> = { RESOURCE_THRESHOLD: 'Umbral de consumo', DEVICE_STATUS: 'Estado de dispositivo', MANUAL: 'Manual' };
const actionLabels: Record<string, string> = { CREATE_ALERT: 'crear alerta', DEVICE_COMMAND: 'enviar comando' };
const severityLabels: Record<string, string> = { INFO: 'Información', WARNING: 'Advertencia', CRITICAL: 'Crítica' };

function describeRule(rule: AutomationRule): string {
  const trigger = triggerLabels[rule.trigger_type] ?? rule.trigger_type;
  const action = actionLabels[rule.action_type] ?? rule.action_type;
  return `${trigger} → ${action}${rule.enabled ? '' : ' · pausada'}`;
}

type Props = { homeId?: number | null; canManage?: boolean; canOperate?: boolean };

export function OperationsOverview({ homeId, canManage = true, canOperate = true }: Props) {
  const { alerts, rules, loading, error, resolve, execute, toggle } = useOperations(homeId);
  const [alertNotice, setAlertNotice] = useState<NoticeState>(null);
  const [ruleNotice, setRuleNotice] = useState<NoticeState>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<void>, success: string, setNotice: (value: NoticeState) => void) {
    setBusy(key);
    try {
      await action();
      setNotice({ kind: 'success', message: success });
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'La operación no se completó.') });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <article className="panel devices-panel" id="alertas">
        <div className="panel-heading">
          <div><p className="eyebrow">Alertas</p><h3>Situaciones que requieren atención</h3></div>
          <span className="device-count" aria-label={`${alerts.length} alertas abiertas`}>{alerts.length}</span>
        </div>

        {error && <p className="inline-error" role="alert">{error}</p>}
        <Notice notice={alertNotice} onClose={() => setAlertNotice(null)} />

        {loading ? <LoadingState label="Cargando alertas…" /> : alerts.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><FontAwesomeIcon icon={faCircleCheck} /></div>
            <strong>Todo en orden</strong>
            <p>No hay alertas abiertas.</p>
          </div>
        ) : (
          <div className="device-list">
            {alerts.slice(0, 5).map((alert) => (
              <div className="device-row" key={alert.id}>
                <div className={`device-icon severity-${alert.severity.toLowerCase()}`} title={severityLabels[alert.severity]}>
                  <FontAwesomeIcon icon={faTriangleExclamation} />
                </div>
                <div className="device-copy">
                  <strong>{alert.title}</strong>
                  <span>{severityLabels[alert.severity] ?? alert.severity} · {alert.message || new Date(alert.created_at).toLocaleString('es-DO')}</span>
                </div>
                {canOperate && (
                  <button className="secondary-button" type="button" disabled={busy !== null}
                    onClick={() => void run(`alert-${alert.id}`, () => resolve(alert.id), `Alerta «${alert.title}» resuelta.`, setAlertNotice)}>
                    {busy === `alert-${alert.id}` ? 'Resolviendo…' : 'Resolver'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </article>

      <article className="panel devices-panel" id="automatizaciones">
        <div className="panel-heading">
          <div><p className="eyebrow">Automatización</p><h3>Reglas inteligentes</h3></div>
          <span className="device-count" aria-label={`${rules.filter((rule) => rule.enabled).length} reglas activas`}>{rules.filter((rule) => rule.enabled).length}</span>
        </div>
        <Notice notice={ruleNotice} onClose={() => setRuleNotice(null)} />

        {loading ? <LoadingState label="Cargando reglas…" /> : rules.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><FontAwesomeIcon icon={faGear} /></div>
            <strong>Sin reglas todavía</strong>
            <p>Las automatizaciones configuradas aparecerán aquí.</p>
          </div>
        ) : (
          <div className="device-list">
            {rules.slice(0, 5).map((rule) => (
              <div className="device-row" key={rule.id}>
                <div className="device-icon"><FontAwesomeIcon icon={faGear} /></div>
                <div className="device-copy">
                  <strong>{rule.name}</strong>
                  <span>{describeRule(rule)}</span>
                </div>
                {canManage && (
                  <div className="row-actions">
                    <button className="secondary-button" type="button" aria-pressed={rule.enabled} disabled={busy !== null}
                      onClick={() => void run(`toggle-${rule.id}`, () => toggle(rule.id, !rule.enabled), rule.enabled ? `Regla «${rule.name}» pausada.` : `Regla «${rule.name}» activada.`, setRuleNotice)}>
                      {rule.enabled ? 'Pausar' : 'Activar'}
                    </button>
                    <button className="secondary-button" type="button" disabled={!rule.enabled || busy !== null}
                      onClick={() => void run(`rule-${rule.id}`, () => execute(rule.id), `Regla «${rule.name}» ejecutada.`, setRuleNotice)}>
                      {busy === `rule-${rule.id}` ? 'Ejecutando…' : 'Ejecutar'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </article>
    </>
  );
}
