import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faFlask, faHouse, faMicrochip } from '@fortawesome/free-solid-svg-icons';
import { useState, type FormEvent } from 'react';

import { api } from '../api/http';
import ecohomeLogo from '../assets/branding/ecohome-logo-3d.png';
import type { Home } from '../types/homes';
import { HomeForm } from './admin/HomeForm';
import { Notice, errorText, type NoticeState } from './ui/Notice';

type Props = {
  displayName: string;
  onFinished: (home: Home) => Promise<void> | void;
  onLogout: () => void;
};

const SUGGESTED_ROOMS = ['Sala', 'Cocina', 'Dormitorio', 'Baño', 'Lavandería'];

/** Configuración inicial para usuarios sin hogares: hogar → habitaciones → datos. */
export function Onboarding({ displayName, onFinished, onLogout }: Props) {
  const [home, setHome] = useState<Home | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [rooms, setRooms] = useState<string[]>(['Sala', 'Cocina']);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);

  function toggleRoom(name: string) {
    setRooms((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);
  }

  async function saveRooms(event: FormEvent) {
    event.preventDefault();
    if (!home) return;
    setBusy(true);
    try {
      for (const name of rooms) await api.createRoom(home.id, name);
      setStep(3);
      setNotice(null);
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudieron crear las habitaciones.') });
    } finally {
      setBusy(false);
    }
  }

  async function simulate() {
    if (!home) return;
    setBusy(true);
    try {
      const result = await api.runSimulation(10, home.id, true);
      setNotice({ kind: 'success', message: `Se registraron ${result.demoDevicesCreated ?? 0} medidores de demostración y ${result.telemetryCreated} lecturas.` });
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudo ejecutar la simulación.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell onboarding-shell">
      <section className="auth-card onboarding-card" aria-labelledby="onboarding-title">
        <img className="auth-brand-logo" src={ecohomeLogo} alt="EcoHome Smart Living" />
        <p className="eyebrow">Bienvenido, {displayName}</p>
        <h1 id="onboarding-title">Configura tu hogar</h1>
        <ol className="onboarding-steps" aria-label="Progreso de la configuración">
          {[{ n: 1, label: 'Hogar', icon: faHouse }, { n: 2, label: 'Habitaciones', icon: faMicrochip }, { n: 3, label: 'Datos', icon: faFlask }].map((item) => (
            <li key={item.n} className={step === item.n ? 'current' : step > item.n ? 'done' : ''} aria-current={step === item.n ? 'step' : undefined}>
              <span aria-hidden="true"><FontAwesomeIcon icon={step > item.n ? faCheck : item.icon} /></span>{item.label}
            </li>
          ))}
        </ol>
        <Notice notice={notice} onClose={() => setNotice(null)} />

        {step === 1 && (
          <>
            <p className="subtitle">Crea tu primer hogar. Podrás añadir más hogares e invitar a otras personas después.</p>
            <HomeForm submitLabel="Crear hogar" onSubmit={async (input) => { setHome(await api.createHome(input)); setStep(2); }} />
          </>
        )}

        {step === 2 && (
          <form onSubmit={saveRooms} className="admin-form">
            <fieldset className="chip-fieldset">
              <legend className="subtitle">Elige las habitaciones de «{home?.name}»:</legend>
              <div className="chip-group">
                {[...new Set([...SUGGESTED_ROOMS, ...rooms])].map((name) => (
                  <label key={name} className={`chip ${rooms.includes(name) ? 'selected' : ''}`}>
                    <input type="checkbox" checked={rooms.includes(name)} onChange={() => toggleRoom(name)} />
                    {name}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="inline-form">
              <label className="form-field grow" htmlFor="onboarding-room">
                <span>Otra habitación</span>
                <input id="onboarding-room" value={custom} maxLength={80} onChange={(event) => setCustom(event.target.value)} />
              </label>
              <button type="button" className="secondary-button" onClick={() => { if (custom.trim() && !rooms.includes(custom.trim())) setRooms([...rooms, custom.trim()]); setCustom(''); }}>Añadir</button>
            </div>
            <div className="form-actions">
              <button type="button" className="secondary-button" onClick={() => setStep(3)}>Omitir</button>
              <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Guardando…' : 'Continuar'}</button>
            </div>
          </form>
        )}

        {step === 3 && home && (
          <div className="admin-form">
            <p className="subtitle">
              Registra tus dispositivos desde <strong>Gestión → Dispositivos</strong>, o genera datos de demostración: se registran un medidor eléctrico, uno de agua y uno de gas, y el simulador produce lecturas para ellos.
            </p>
            <div className="form-actions">
              <button type="button" className="secondary-button" onClick={() => void simulate()} disabled={busy}>
                <FontAwesomeIcon icon={faFlask} /> {busy ? 'Simulando…' : 'Generar datos de demostración'}
              </button>
              <button type="button" className="primary-button" onClick={() => void onFinished(home)}>Ir al dashboard</button>
            </div>
          </div>
        )}

        <button type="button" className="link-button" onClick={onLogout}>Cerrar sesión</button>
      </section>
    </main>
  );
}
