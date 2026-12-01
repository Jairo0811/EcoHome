import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBolt,
  faCalendarDays,
  faCircleCheck,
  faCircleExclamation,
  faDroplet,
  faFireFlameSimple,
  faHouse,
  faLeaf,
  faMicrochip,
  faRightFromBracket,
  faRotateRight,
} from '@fortawesome/free-solid-svg-icons';

import { useEffect, useRef } from 'react';

import { AdvancedAnalytics } from './components/AdvancedAnalytics';
import { ManageHome } from './components/admin/ManageHome';
import { HomeSelector } from './components/HomeSelector';
import { Onboarding } from './components/Onboarding';
import { LoadingState } from './components/ui/LoadingState';
import { HomeProvider, roleLabels, useHomes } from './context/HomeContext';
import { useHashView } from './hooks/useHashView';
import { DeviceStatus } from './components/DeviceStatus';
import { LoginScreen } from './components/LoginScreen';
import { OperationsOverview } from './components/OperationsOverview';
import { RecommendationsOverview } from './components/RecommendationsOverview';
import { ResourceOverview } from './components/ResourceOverview';
import { SecurityOverview } from './components/SecurityOverview';
import { Sidebar } from './components/Sidebar';
import { SimulatorPanel } from './components/SimulatorPanel';
import { StatCard } from './components/StatCard';
import { useAuth } from './hooks/useAuth';
import { useDashboard } from './hooks/useDashboard';
import type { AuthUser } from './types/auth';

const emptyDashboard = {
  homes: 0,
  devices: { total: 0, online: 0, warning: 0, offline: 0 },
  consumption24h: { energyKwh: 0, waterLiters: 0, gasM3: 0 },
  recentDevices: [],
};

function DashboardApp({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const { homes, activeHome, activeHomeId, permissions, reload: reloadHomes } = useHomes();
  const [view, setView] = useHashView();
  const { data, loading, error, reload } = useDashboard(activeHomeId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dashboard = data ?? emptyDashboard;
  const roleLabel = activeHome?.my_role ? roleLabels[activeHome.my_role] : 'Sin rol';

  // Mueve el foco al encabezado al cambiar de vista (lectores de pantalla y teclado).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    headingRef.current?.focus();
  }, [view]);
  const connectedPercent = dashboard.devices.total
    ? Math.round((dashboard.devices.online / dashboard.devices.total) * 100)
    : 0;
  const displayName = user.first_name || user.username;
  const allOnline = dashboard.devices.total > 0 && dashboard.devices.online === dashboard.devices.total;
  const statusTitle = loading && !data
    ? 'Cargando estado…'
    : dashboard.devices.total === 0
    ? 'Sin dispositivos'
    : allOnline
      ? 'Todo en orden'
      : 'Revisa tus dispositivos';
  const statusDetail = dashboard.devices.total === 0
    ? 'Añade dispositivos para comenzar el monitoreo'
    : `${dashboard.devices.online} de ${dashboard.devices.total} dispositivos en línea`;
  const rawToday = new Intl.DateTimeFormat('es-DO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
  const today = rawToday.charAt(0).toUpperCase() + rawToday.slice(1);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Sidebar view={view} onViewChange={setView} />
      <main className="main-content" id="contenido" tabIndex={-1}>
        <header className="topbar" id="inicio">
          <div className="topbar-copy">
            <p className="eyebrow">{view === 'manage' ? 'Gestión' : 'Dashboard'}</p>
            <h1 ref={headingRef} tabIndex={-1}>{view === 'manage' ? 'Configuración del hogar' : `Hola, ${displayName}`}</h1>
            <p className="subtitle">
              {view === 'manage' ? 'Hogares, habitaciones, dispositivos, límites y miembros.' : `Resumen de ${activeHome?.name ?? 'tu hogar inteligente'}.`}
            </p>
          </div>

          <div className="topbar-actions">
            <HomeSelector />
            <div className="date-chip" aria-label={`Fecha: ${today}`}>
              <FontAwesomeIcon icon={faCalendarDays} />
              <span>{today}</span>
            </div>
            <div className="user-summary" aria-label={`Sesión de ${displayName}`}>
              <div className="avatar" aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</div>
              <div>
                <strong>{displayName}</strong>
                <span>{roleLabel}</span>
              </div>
            </div>
            <button className="logout-button" onClick={onLogout} title="Cerrar sesión" aria-label="Cerrar sesión">
              <FontAwesomeIcon icon={faRightFromBracket} />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </header>

        {view === 'manage' ? <ManageHome /> : (<>
        {error && (
          <div className="connection-warning" role="alert">
            <span>{error}</span>
            <button type="button" className="link-button" onClick={() => void reload()}><FontAwesomeIcon icon={faRotateRight} /> Reintentar</button>
          </div>
        )}

        <section className="hero-panel">
          <div className="hero-copy">
            <span className="hero-kicker"><FontAwesomeIcon icon={faLeaf} /> EcoHome Smart Living</span>
            <h2>Tecnología para un hogar <span>más consciente.</span></h2>
            <p>Controla tus dispositivos, monitorea recursos y automatiza tareas desde un mismo lugar.</p>
          </div>
          <div className={`hero-status ${allOnline ? 'hero-status-ok' : 'hero-status-attention'}`}>
            <div className="hero-status-icon">
              <FontAwesomeIcon icon={allOnline ? faCircleCheck : faCircleExclamation} />
            </div>
            <div>
              <strong>{statusTitle}</strong>
              <span>{statusDetail}</span>
            </div>
          </div>
        </section>

        <section className="stats-grid stats-grid-five" aria-label="Indicadores principales">
          <StatCard label="Hogares" value={String(homes.length)} detail={activeHome ? `activo: ${activeHome.name}` : 'registrados'} icon={faHouse} accent="green" />
          <StatCard label="Dispositivos" value={`${dashboard.devices.online}/${dashboard.devices.total}`} detail={`${connectedPercent}% conectados${dashboard.devices.offline ? ` · ${dashboard.devices.offline} sin conexión` : ''}`} icon={faMicrochip} accent="blue" />
          <StatCard label="Energía · 24 h" value={`${dashboard.consumption24h.energyKwh.toFixed(1)} kWh`} detail="consumo" icon={faBolt} accent="orange" />
          <StatCard label="Agua · 24 h" value={`${dashboard.consumption24h.waterLiters.toFixed(0)} L`} detail="consumo" icon={faDroplet} accent="cyan" />
          <StatCard label="Gas · 24 h" value={`${dashboard.consumption24h.gasM3.toFixed(2)} m³`} detail="consumo" icon={faFireFlameSimple} accent="orange" />
        </section>

        <section className="content-grid dashboard-overview">
          <article className="panel devices-panel" id="dispositivos">
            <div className="panel-heading">
              <div><p className="eyebrow">IoT</p><h3>Dispositivos recientes</h3></div>
              <span className="device-count">{dashboard.recentDevices.length}</span>
            </div>
            {loading && !data ? <LoadingState label="Cargando dispositivos…" /> : dashboard.recentDevices.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon"><FontAwesomeIcon icon={faMicrochip} /></div>
                <strong>Sin actividad reciente</strong>
                <p>{permissions.manage ? 'Registra dispositivos en Gestión o usa el simulador.' : 'Los dispositivos conectados aparecerán aquí.'}</p>
                {permissions.manage && <button type="button" className="secondary-button" onClick={() => setView('manage')}>Ir a Gestión</button>}
              </div>
            ) : dashboard.recentDevices.map((device) => (
              <div className="device-row" key={device.id}>
                <div className="device-icon"><FontAwesomeIcon icon={faMicrochip} /></div>
                <div className="device-copy">
                  <strong>{device.name}</strong>
                  <span>{device.room ?? 'Sin habitación'} · {device.type}</span>
                </div>
                <DeviceStatus status={device.status} />
              </div>
            ))}
          </article>
          <ResourceOverview homeId={activeHomeId} />
        </section>

        <section className="content-grid">
          <SecurityOverview homeId={activeHomeId} canManage={permissions.manage} />
          <AdvancedAnalytics homeId={activeHomeId} />
        </section>
        <section className="content-grid">
          <RecommendationsOverview homeId={activeHomeId} canManage={permissions.manage} canOperate={permissions.operate} />
        </section>
        <section className="content-grid">
          <OperationsOverview homeId={activeHomeId} canManage={permissions.manage} canOperate={permissions.operate} />
        </section>
        <section className="content-grid dashboard-secondary">
          <SimulatorPanel hasHome={activeHomeId !== null} homeId={activeHomeId} canManage={permissions.manage}
            onSimulated={() => { void reload(); void reloadHomes(); }} />
        </section>
        </>)}
      </main>
    </div>
  );
}

function AuthenticatedApp({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const { homes, loading, error, reload, selectHome } = useHomes();
  const displayName = user.first_name || user.username;

  if (loading) return <div className="auth-loading" role="status">Cargando tus hogares…</div>;
  if (error && homes.length === 0) {
    return (
      <main className="auth-shell">
        <section className="auth-card" role="alert">
          <h1>No se pudo cargar EcoHome</h1>
          <p className="subtitle">{error}</p>
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={onLogout}>Cerrar sesión</button>
            <button type="button" className="primary-button" onClick={() => void reload()}>Reintentar</button>
          </div>
        </section>
      </main>
    );
  }
  if (homes.length === 0) {
    return (
      <Onboarding displayName={displayName} onLogout={onLogout}
        onFinished={async (home) => { await reload(); selectHome(home.id); }} />
    );
  }
  return <DashboardApp user={user} onLogout={onLogout} />;
}

export default function App() {
  const auth = useAuth();

  if (auth.loading) return <div className="auth-loading" role="status">Cargando EcoHome…</div>;
  if (auth.restoreError && !auth.user) return (
    <main className="auth-shell">
      <section className="auth-card" role="alert">
        <h1>No se pudo restaurar tu sesión</h1>
        <p className="subtitle">{auth.restoreError}</p>
        <div className="form-actions">
          <button type="button" className="secondary-button" onClick={() => void auth.logout()}>Cerrar sesión</button>
          <button type="button" className="primary-button" onClick={() => void auth.retrySession()}>Reintentar</button>
        </div>
      </section>
    </main>
  );
  if (!auth.user) return <LoginScreen error={auth.error} onLogin={auth.login} onRegister={auth.register} />;

  return (
    <HomeProvider key={auth.user.id}>
      <AuthenticatedApp user={auth.user} onLogout={() => void auth.logout()} />
    </HomeProvider>
  );
}
