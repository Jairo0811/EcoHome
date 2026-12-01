import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGaugeHigh, faTrash } from '@fortawesome/free-solid-svg-icons';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { api } from '../../api/http';
import type { Home, ResourceLimit } from '../../types/homes';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { LoadingState } from '../ui/LoadingState';
import { Notice, errorText, type NoticeState } from '../ui/Notice';
import { metricLabels } from './labels';

type Metric = ResourceLimit['metric'];
type Props = { home: Home; canManage: boolean; onChanged: () => void };
type Draft = { daily_limit: string; warning_percent: string; active: boolean };

const METRICS = Object.keys(metricLabels) as Metric[];

export function LimitsSection({ home, canManage, onChanged }: Props) {
  const id = useId();
  const [limits, setLimits] = useState<ResourceLimit[] | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<Metric, Draft>>>({});
  const [toDelete, setToDelete] = useState<ResourceLimit | null>(null);
  const [busy, setBusy] = useState<Metric | 'delete' | null>(null);
  const [notice, setNotice] = useState<NoticeState>(null);

  // Ignora respuestas de cargas anteriores (doble efecto en desarrollo o red lenta)
  // para que no sobrescriban lo que el usuario ya está editando.
  const loadGeneration = useRef(0);

  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    try {
      const data = await api.listLimits(home.id);
      if (generation !== loadGeneration.current) return;
      setLimits(data);
      const next: Partial<Record<Metric, Draft>> = {};
      for (const metric of METRICS) {
        const limit = data.find((item) => item.metric === metric);
        next[metric] = { daily_limit: limit ? String(Number(limit.daily_limit)) : '', warning_percent: String(limit?.warning_percent ?? 80), active: limit?.active ?? true };
      }
      setDrafts(next);
    } catch (cause) {
      if (generation !== loadGeneration.current) return;
      setLimits([]);
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudieron cargar los límites.') });
    }
  }, [home.id]);

  useEffect(() => { setLimits(null); void load(); }, [load]);

  async function save(event: FormEvent, metric: Metric) {
    event.preventDefault();
    const draft = drafts[metric];
    if (!draft) return;
    const value = Number(draft.daily_limit);
    const warning = Number(draft.warning_percent);
    if (!Number.isFinite(value) || value <= 0) return setNotice({ kind: 'error', message: `El límite diario de ${metricLabels[metric].label.toLowerCase()} debe ser mayor que cero.` });
    if (!Number.isInteger(warning) || warning < 1 || warning > 100) return setNotice({ kind: 'error', message: 'El aviso debe ser un porcentaje entero entre 1 y 100.' });
    const existing = limits?.find((item) => item.metric === metric);
    const input = { home: home.id, metric, daily_limit: String(value), warning_percent: warning, active: draft.active };
    setBusy(metric);
    try {
      if (existing) await api.updateLimit(existing.id, input);
      else await api.createLimit(input);
      setNotice({ kind: 'success', message: `Límite de ${metricLabels[metric].label.toLowerCase()} guardado.` });
      await load();
      onChanged();
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudo guardar el límite.') });
    } finally {
      setBusy(null);
    }
  }

  async function remove(limit: ResourceLimit) {
    setBusy('delete');
    try {
      await api.deleteLimit(limit.id);
      setNotice({ kind: 'success', message: 'Límite eliminado.' });
      setToDelete(null);
      await load();
      onChanged();
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudo eliminar el límite.') });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="admin-section">
      <div className="admin-section-heading">
        <h3 id={`${id}-title`}>Límites diarios de consumo</h3>
      </div>
      <p className="section-help">
        Cada límite se compara con el consumo de las últimas 24 horas. Al superar el porcentaje de aviso se genera una alerta de advertencia, y al superar el 100 %, una crítica.
      </p>
      <Notice notice={notice} onClose={() => setNotice(null)} />
      {limits === null ? <LoadingState label="Cargando límites…" /> : (
        <div className="limit-grid">
          {METRICS.map((metric) => {
            const { label, unit } = metricLabels[metric];
            const draft = drafts[metric];
            const existing = limits.find((item) => item.metric === metric);
            if (!draft) return null;
            return (
              <form key={metric} className="limit-card" onSubmit={(event) => void save(event, metric)} aria-label={`Límite de ${label}`}>
                <div className="limit-card-heading">
                  <FontAwesomeIcon icon={faGaugeHigh} aria-hidden="true" />
                  <strong>{label}</strong>
                  <span className="period-chip">{existing ? (existing.active ? 'Activo' : 'Pausado') : 'Sin límite'}</span>
                </div>
                <label className="form-field" htmlFor={`${id}-${metric}-limit`}>
                  <span>Límite por día ({unit})</span>
                  <input id={`${id}-${metric}-limit`} type="number" inputMode="decimal" min="0.001" step="any" value={draft.daily_limit} disabled={!canManage}
                    onChange={(event) => setDrafts({ ...drafts, [metric]: { ...draft, daily_limit: event.target.value } })} />
                </label>
                <label className="form-field" htmlFor={`${id}-${metric}-warning`}>
                  <span>Avisar al alcanzar (%)</span>
                  <input id={`${id}-${metric}-warning`} type="number" min="1" max="100" step="1" value={draft.warning_percent} disabled={!canManage}
                    onChange={(event) => setDrafts({ ...drafts, [metric]: { ...draft, warning_percent: event.target.value } })} />
                </label>
                <label className="check-field">
                  <input type="checkbox" checked={draft.active} disabled={!canManage}
                    onChange={(event) => setDrafts({ ...drafts, [metric]: { ...draft, active: event.target.checked } })} />
                  <span>Límite activo</span>
                </label>
                {canManage && (
                  <div className="form-actions">
                    {existing && (
                      <button type="button" className="icon-button danger" aria-label={`Eliminar límite de ${label}`} onClick={() => setToDelete(existing)}>
                        <FontAwesomeIcon icon={faTrash} />
                      </button>
                    )}
                    <button className="primary-button" type="submit" disabled={busy !== null}>{busy === metric ? 'Guardando…' : 'Guardar'}</button>
                  </div>
                )}
              </form>
            );
          })}
        </div>
      )}
      <ConfirmDialog open={toDelete !== null} busy={busy === 'delete'}
        title={`¿Eliminar el límite de ${toDelete ? metricLabels[toDelete.metric].label.toLowerCase() : ''}?`}
        onCancel={() => setToDelete(null)} onConfirm={() => { if (toDelete) void remove(toDelete); }}>
        <p>Dejarán de generarse alertas para este recurso. La telemetría no se elimina.</p>
      </ConfirmDialog>
    </section>
  );
}
