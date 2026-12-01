import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { api } from '../../api/http';
import { roleLabels, useHomes } from '../../context/HomeContext';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Notice, errorText, type NoticeState } from '../ui/Notice';
import { DevicesSection } from './DevicesSection';
import { HomeForm } from './HomeForm';
import { LimitsSection } from './LimitsSection';
import { MembersSection } from './MembersSection';
import { RoomsSection } from './RoomsSection';

const TABS = [
  { key: 'general', label: 'Hogar' },
  { key: 'rooms', label: 'Habitaciones' },
  { key: 'devices', label: 'Dispositivos' },
  { key: 'limits', label: 'Límites' },
  { key: 'members', label: 'Miembros' },
] as const;
type TabKey = typeof TABS[number]['key'];

export function ManageHome() {
  const id = useId();
  const { activeHome, permissions, reload, selectHome } = useHomes();
  const [tab, setTab] = useState<TabKey>('general');
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (!activeHome) return null;
  const home = activeHome;

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = (keys[event.key] + TABS.length) % TABS.length;
    setTab(TABS[next].key);
    tabRefs.current[next]?.focus();
  }

  async function removeHome() {
    setBusy(true);
    try {
      await api.deleteHome(home.id);
      setDeleting(false);
      const remaining = await reload();
      if (remaining[0]) selectHome(remaining[0].id);
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudo eliminar el hogar.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="panel manage-panel" aria-labelledby={`${id}-title`}>
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Configuración</p>
          <h2 id={`${id}-title`} className="manage-title">{home.name}</h2>
        </div>
        <span className={`role-badge role-${(home.my_role ?? 'viewer').toLowerCase()}`}>Tu rol: {roleLabels[home.my_role ?? 'VIEWER']}</span>
      </div>
      {!permissions.manage && (
        <p className="readonly-banner" role="note">
          Tienes acceso de {roleLabels[home.my_role ?? 'VIEWER'].toLowerCase()}: puedes consultar la configuración, pero solo propietarios y administradores pueden modificarla.
        </p>
      )}

      <div className="tab-list" role="tablist" aria-label="Secciones de configuración">
        {TABS.map((item, index) => (
          <button key={item.key} ref={(node) => { tabRefs.current[index] = node; }} role="tab" type="button"
            id={`${id}-tab-${item.key}`} aria-controls={`${id}-panel`} aria-selected={tab === item.key}
            tabIndex={tab === item.key ? 0 : -1} className={`tab ${tab === item.key ? 'active' : ''}`}
            onClick={() => setTab(item.key)} onKeyDown={(event) => onTabKey(event, index)}>
            {item.label}
          </button>
        ))}
      </div>

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`} className="tab-panel">
        {tab === 'general' && (
          <section className="admin-section">
            <Notice notice={notice} onClose={() => setNotice(null)} />
            <HomeForm key={home.id} initial={home} submitLabel="Guardar cambios" disabled={!permissions.manage}
              onSubmit={async (input) => { await api.updateHome(home.id, input); await reload(); setNotice({ kind: 'success', message: 'Hogar actualizado.' }); }} />
            <div className="admin-subsection">
              <h3>Otro hogar</h3>
              {creating ? (
                <HomeForm submitLabel="Crear hogar" onSubmit={async (input) => {
                  const created = await api.createHome(input);
                  await reload();
                  selectHome(created.id);
                  setCreating(false);
                  setNotice({ kind: 'success', message: `Hogar «${created.name}» creado y seleccionado.` });
                }} />
              ) : (
                <button className="secondary-button" type="button" onClick={() => setCreating(true)}>Crear otro hogar</button>
              )}
            </div>
            {permissions.delete && (
              <div className="admin-subsection danger-zone">
                <h3>Zona de peligro</h3>
                <p>Eliminar el hogar borra sus habitaciones, dispositivos, telemetría, reglas y alertas.</p>
                <button className="danger-button" type="button" onClick={() => setDeleting(true)}>Eliminar hogar</button>
              </div>
            )}
          </section>
        )}
        {tab === 'rooms' && <RoomsSection home={home} canManage={permissions.manage} onChanged={() => void reload()} />}
        {tab === 'devices' && <DevicesSection home={home} canManage={permissions.manage} onChanged={() => void reload()} />}
        {tab === 'limits' && <LimitsSection home={home} canManage={permissions.manage} onChanged={() => void reload()} />}
        {tab === 'members' && <MembersSection home={home} canManage={permissions.manage} onChanged={reload} />}
      </div>

      <ConfirmDialog open={deleting} busy={busy} title={`¿Eliminar el hogar «${home.name}»?`} confirmLabel="Eliminar definitivamente"
        confirmText={home.name} onCancel={() => setDeleting(false)} onConfirm={() => void removeHome()}>
        <p>Se eliminarán de forma permanente todos los datos asociados. Esta acción no se puede deshacer.</p>
      </ConfirmDialog>
    </article>
  );
}
