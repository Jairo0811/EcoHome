import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBolt,
  faChartLine,
  faGear,
  faSliders,
  faHouse,
  faMicrochip,
  faShieldHalved,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';

import ecohomeIsotipo from '../assets/branding/ecohome-isotipo.png';

const navigation = [
  { icon: faHouse, label: 'Inicio', target: 'inicio' },
  { icon: faMicrochip, label: 'Dispositivos', target: 'dispositivos' },
  { icon: faBolt, label: 'Consumo', target: 'consumo' },
  { icon: faShieldHalved, label: 'Seguridad', target: 'seguridad' },
  { icon: faGear, label: 'Automatizaciones', target: 'automatizaciones' },
  { icon: faTriangleExclamation, label: 'Alertas', target: 'alertas' },
  { icon: faChartLine, label: 'Reportes', target: 'reportes' },
] as const;

export type AppView = 'dashboard' | 'manage';

type Props = {
  view?: AppView;
  onViewChange?: (view: AppView) => void;
};

export function Sidebar({ view = 'dashboard', onViewChange }: Props) {
  const [activeTarget, setActiveTarget] = useState('inicio');

  function scrollTo(target: string) {
    const destination = document.getElementById(target);
    if (!destination) return false;
    destination.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return true;
  }

  function navigateTo(target: string) {
    if (view !== 'dashboard' && onViewChange) {
      onViewChange('dashboard');
      setActiveTarget(target);
      // Espera a que el dashboard se renderice antes de desplazarse.
      window.setTimeout(() => scrollTo(target), 50);
      return;
    }
    if (scrollTo(target)) setActiveTarget(target);
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <img src={ecohomeIsotipo} alt="" className="brand-isotipo" />
        </div>
        <div className="brand-copy">
          <div>
            <span className="brand-eco">Eco</span>
            <span className="brand-home">Home</span>
          </div>
          <small>Smart Living</small>
        </div>
      </div>

      <nav className="navigation" aria-label="Navegación principal">
        {navigation.map(({ icon, label, target }) => {
          const active = view === 'dashboard' && activeTarget === target;
          return (
            <button
              className={`nav-item ${active ? 'active' : ''}`}
              key={target}
              type="button"
              onClick={() => navigateTo(target)}
              aria-current={active ? 'page' : undefined}
              title={label}
            >
              <span className="nav-icon" aria-hidden="true">
                <FontAwesomeIcon icon={icon} />
              </span>
              <span>{label}</span>
            </button>
          );
        })}
        {onViewChange && (
          <button
            className={`nav-item nav-manage ${view === 'manage' ? 'active' : ''}`}
            type="button"
            onClick={() => onViewChange('manage')}
            aria-current={view === 'manage' ? 'page' : undefined}
            title="Gestión del hogar"
          >
            <span className="nav-icon" aria-hidden="true"><FontAwesomeIcon icon={faSliders} /></span>
            <span>Gestión</span>
          </button>
        )}
      </nav>

      <div className="sidebar-footer">
        <span className="status-dot" />
        <span>EcoHome {__APP_VERSION__}</span>
      </div>
    </aside>
  );
}
