import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFileArrowDown } from '@fortawesome/free-solid-svg-icons';
import { useId, useState } from 'react';

import { api } from '../api/http';
import { useReports } from '../hooks/useReports';
import { LoadingState } from './ui/LoadingState';
import { Notice, errorText, type NoticeState } from './ui/Notice';

type Metric = 'ENERGY_KWH' | 'WATER_L' | 'GAS_M3';
const metrics: Array<{ value: Metric; label: string; unit: string }> = [
  { value: 'ENERGY_KWH', label: 'Energía', unit: 'kWh' },
  { value: 'WATER_L', label: 'Agua', unit: 'L' },
  { value: 'GAS_M3', label: 'Gas', unit: 'm³' },
];
const periods = [7, 30, 90] as const;
const number = (value: number) => value.toLocaleString('es-DO', { maximumFractionDigits: 2 });

export function AdvancedAnalytics({ homeId }: { homeId?: number | null }) {
  const id = useId();
  const [days, setDays] = useState<(typeof periods)[number]>(30);
  const [metric, setMetric] = useState<Metric>('ENERGY_KWH');
  const { data, loading, error } = useReports(homeId, days);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [downloading, setDownloading] = useState(false);
  const meta = metrics.find((item) => item.value === metric) ?? metrics[0];

  async function downloadCsv() {
    setDownloading(true);
    try {
      const { blob, filename } = await api.downloadConsumptionCsv(homeId, days);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice({ kind: 'success', message: `CSV de los últimos ${days} días descargado.` });
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudo descargar el CSV.') });
    } finally {
      setDownloading(false);
    }
  }

  const trend = data?.trends[metric] ?? [];
  const peak = Math.max(...trend.map((item) => item.total), 1);
  const total = trend.reduce((sum, item) => sum + item.total, 0);

  return (
    <article className="panel consumption-panel analytics-panel" id="reportes" aria-labelledby={`${id}-title`}>
      <div className="panel-heading">
        <div><p className="eyebrow">Analítica · {days} días</p><h3 id={`${id}-title`}>Rendimiento del hogar</h3></div>
        <button type="button" className="secondary-button" onClick={() => void downloadCsv()} disabled={downloading}>
          <FontAwesomeIcon icon={faFileArrowDown} /> {downloading ? 'Generando…' : 'Descargar CSV'}
        </button>
      </div>
      <div className="analytics-controls">
        <div className="segmented" role="group" aria-label="Recurso">
          {metrics.map((item) => (
            <button key={item.value} type="button" aria-pressed={metric === item.value} className={metric === item.value ? 'active' : ''} onClick={() => setMetric(item.value)}>{item.label}</button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Periodo">
          {periods.map((value) => (
            <button key={value} type="button" aria-pressed={days === value} className={days === value ? 'active' : ''} onClick={() => setDays(value)}>{value} d</button>
          ))}
        </div>
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />
      {error && <p className="inline-error" role="alert">{error}</p>}

      {loading && !data ? <LoadingState label="Cargando analítica…" /> : data && (
        <>
          <div className="analytics-kpis">
            <div><strong>{data.alerts.open}</strong><span>alertas abiertas</span></div>
            <div><strong>{data.securityEvents}</strong><span>eventos de seguridad</span></div>
            <div><strong>{data.automationExecutions}</strong><span>automatizaciones</span></div>
          </div>
          <div className="resource-list analytics-trend">
            <strong>Tendencia de {meta.label.toLowerCase()} · total {number(total)} {meta.unit}</strong>
            {trend.length === 0 ? (
              <p className="subtitle">Sin datos históricos en este periodo.</p>
            ) : (
              <div className="energy-bars" role="img" aria-label={`Consumo diario de ${meta.label.toLowerCase()} en ${trend.length} días con datos; máximo ${number(peak)} ${meta.unit}`}>
                {trend.map((point) => (
                  <span key={point.date} title={`${point.date}: ${number(point.total)} ${meta.unit}`}
                    style={{ height: `${Math.max((point.total / peak) * 100, 4)}%` }} />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </article>
  );
}
