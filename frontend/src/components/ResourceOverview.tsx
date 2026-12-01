import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBolt, faDroplet, faFireFlameSimple } from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { useId, useState } from 'react';

import { useResources, type ResourceRange } from '../hooks/useResources';
import type { ResourceMetric } from '../types/resources';
import { LoadingState } from './ui/LoadingState';

const resources: Array<{ metric: ResourceMetric; label: string; unit: string; icon: IconDefinition }> = [
  { metric: 'ENERGY_KWH', label: 'Energía', unit: 'kWh', icon: faBolt },
  { metric: 'WATER_L', label: 'Agua', unit: 'L', icon: faDroplet },
  { metric: 'GAS_M3', label: 'Gas', unit: 'm³', icon: faFireFlameSimple },
];

const ranges: Array<{ value: ResourceRange; label: string; detail: string }> = [
  { value: 'day', label: '24 h', detail: 'últimas 24 horas' },
  { value: 'week', label: '7 días', detail: 'últimos 7 días' },
  { value: 'month', label: '30 días', detail: 'últimos 30 días' },
];

const number = (value: number) => value.toLocaleString('es-DO', { maximumFractionDigits: 2 });

export function ResourceOverview({ homeId }: { homeId?: number | null }) {
  const id = useId();
  const [range, setRange] = useState<ResourceRange>('day');
  const { data, loading, error } = useResources(homeId, range);
  const current = ranges.find((item) => item.value === range) ?? ranges[0];

  return (
    <article className="panel consumption-panel" id="consumo" aria-labelledby={`${id}-title`}>
      <div className="panel-heading">
        <div><p className="eyebrow">Eficiencia</p><h3 id={`${id}-title`}>Consumo y límites</h3></div>
        <div className="segmented" role="group" aria-label="Periodo de consumo">
          {ranges.map((item) => (
            <button key={item.value} type="button" aria-pressed={range === item.value} className={range === item.value ? 'active' : ''} onClick={() => setRange(item.value)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <p className="section-help">
        Consumo de los {current.detail}. Los límites son diarios y se multiplican por los días del periodo.
      </p>

      {error && <p className="inline-error" role="alert">{error}</p>}

      {loading && !data ? <LoadingState label="Calculando consumo…" /> : (
        <div className="resource-list">
          {resources.map(({ metric, label, unit, icon }) => {
            const item = data?.resources[metric];
            const progress = Math.min(item?.progressPercent ?? 0, 100);
            const over = (item?.progressPercent ?? 0) >= 100;
            return (
              <div key={metric}>
                <div className="resource-row">
                  <div className="resource-label">
                    <span className={`resource-symbol resource-${metric.toLowerCase()}`}><FontAwesomeIcon icon={icon} /></span>
                    <span>{label}</span>
                  </div>
                  <strong>
                    {number(item?.total ?? 0)} {unit}
                    {item?.limit ? ` / ${number(item.limit)} ${unit}` : ''}
                  </strong>
                </div>
                <div className={`resource-bar ${over ? 'over-limit' : ''}`} role="progressbar" aria-label={`${label}: ${item?.limit ? `${Math.round(item.progressPercent ?? 0)} % del límite` : 'sin límite configurado'}`}
                  aria-valuemin={0} aria-valuemax={100} aria-valuenow={item?.limit ? Math.round(progress) : undefined}>
                  <span style={{ width: `${progress}%` }} />
                </div>
                <small className="resource-meta">
                  {item?.limit ? `${Math.round(item.progressPercent ?? 0)} % del límite` : 'Sin límite configurado'}
                  {item?.changePercent !== null && item?.changePercent !== undefined ? ` · ${item.changePercent > 0 ? '+' : ''}${number(item.changePercent)} % vs. periodo anterior` : ''}
                </small>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}
