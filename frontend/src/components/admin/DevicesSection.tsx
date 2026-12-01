import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMicrochip, faPen, faTrash } from '@fortawesome/free-solid-svg-icons';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { ApiError, api } from '../../api/http';
import type { Device, DeviceInput, DeviceType, Home, Room } from '../../types/homes';
import { DeviceStatus } from '../DeviceStatus';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { LoadingState } from '../ui/LoadingState';
import { Notice, errorText, type NoticeState } from '../ui/Notice';
import { deviceTypeLabels, formatLastSeen } from './labels';

type Props = { home: Home; canManage: boolean; onChanged: () => void };
type Draft = { id: number | null; name: string; external_id: string; device_type: DeviceType; room: string };

const EXTERNAL_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const emptyDraft: Draft = { id: null, name: '', external_id: '', device_type: 'SMART_PLUG', room: '' };

export function DevicesSection({ home, canManage, onChanged }: Props) {
  const id = useId();
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [toDelete, setToDelete] = useState<Device | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);

  // Ignora respuestas de cargas anteriores (doble efecto en desarrollo o red lenta)
  // para que no sobrescriban lo que el usuario ya está editando.
  const loadGeneration = useRef(0);

  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    try {
      const [deviceList, roomList] = await Promise.all([api.listDevices(home.id), api.listRooms(home.id)]);
      if (generation !== loadGeneration.current) return;
      setDevices(deviceList);
      setRooms(roomList);
    } catch (cause) {
      if (generation !== loadGeneration.current) return;
      setDevices([]);
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudieron cargar los dispositivos.') });
    }
  }, [home.id]);

  useEffect(() => { setDevices(null); setDraft(null); void load(); }, [load]);

  function validate(value: Draft): Record<string, string[]> {
    const found: Record<string, string[]> = {};
    if (!value.name.trim()) found.name = ['El nombre es obligatorio.'];
    if (!EXTERNAL_ID.test(value.external_id.trim())) found.external_id = ['Usa letras, números, «-», «_» o «.» (sin espacios).'];
    return found;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length) return;
    const input: DeviceInput = {
      home: home.id,
      room: draft.room ? Number(draft.room) : null,
      external_id: draft.external_id.trim(),
      name: draft.name.trim(),
      device_type: draft.device_type,
    };
    setBusy(true);
    try {
      if (draft.id) await api.updateDevice(draft.id, input);
      else await api.createDevice(input);
      setNotice({ kind: 'success', message: draft.id ? 'Dispositivo actualizado.' : `Dispositivo «${input.name}» registrado. Aparecerá en línea al enviar telemetría.` });
      setDraft(null);
      await load();
      onChanged();
    } catch (cause) {
      if (cause instanceof ApiError && Object.keys(cause.fieldErrors).length) setErrors(cause.fieldErrors);
      else setNotice({ kind: 'error', message: errorText(cause, 'No se pudo guardar el dispositivo.') });
    } finally {
      setBusy(false);
    }
  }

  async function remove(device: Device) {
    setBusy(true);
    try {
      await api.deleteDevice(device.id);
      setNotice({ kind: 'success', message: `Dispositivo «${device.name}» eliminado.` });
      setToDelete(null);
      await load();
      onChanged();
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudo eliminar el dispositivo.') });
    } finally {
      setBusy(false);
    }
  }

  const field = (name: keyof Draft) => `${id}-${name}`;

  return (
    <section aria-labelledby={`${id}-title`} className="admin-section">
      <div className="admin-section-heading">
        <h3 id={`${id}-title`}>Dispositivos IoT</h3>
        {canManage && !draft && (
          <button className="primary-button" type="button" onClick={() => { setErrors({}); setDraft(emptyDraft); }}>Registrar dispositivo</button>
        )}
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />

      {draft && (
        <form className="admin-form card-form" onSubmit={save} noValidate aria-label={draft.id ? 'Editar dispositivo' : 'Registrar dispositivo'}>
          <div className="form-grid">
            <label className="form-field" htmlFor={field('name')}>
              <span>Nombre *</span>
              <input id={field('name')} value={draft.name} maxLength={120} autoFocus aria-invalid={Boolean(errors.name)}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
              {errors.name && <small className="field-error">{errors.name[0]}</small>}
            </label>
            <label className="form-field" htmlFor={field('external_id')}>
              <span>Identificador MQTT *</span>
              <input id={field('external_id')} value={draft.external_id} maxLength={120} placeholder="ej. sala-enchufe-1"
                aria-invalid={Boolean(errors.external_id)} aria-describedby={`${field('external_id')}-help`}
                onChange={(event) => setDraft({ ...draft, external_id: event.target.value })} />
              <small id={`${field('external_id')}-help`} className="field-help">Tópico: ecohome/{home.id}/devices/{draft.external_id || '<id>'}</small>
              {errors.external_id && <small className="field-error">{errors.external_id[0]}</small>}
            </label>
            <label className="form-field" htmlFor={field('device_type')}>
              <span>Tipo</span>
              <select id={field('device_type')} value={draft.device_type} onChange={(event) => setDraft({ ...draft, device_type: event.target.value as DeviceType })}>
                {Object.entries(deviceTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="form-field" htmlFor={field('room')}>
              <span>Habitación</span>
              <select id={field('room')} value={draft.room} aria-invalid={Boolean(errors.room)} onChange={(event) => setDraft({ ...draft, room: event.target.value })}>
                <option value="">Sin habitación</option>
                {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
              </select>
              {errors.room && <small className="field-error">{errors.room[0]}</small>}
            </label>
          </div>
          {errors.non_field_errors && <p className="field-error" role="alert">{errors.non_field_errors[0]}</p>}
          <div className="form-actions">
            <button className="secondary-button" type="button" onClick={() => setDraft(null)}>Cancelar</button>
            <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </form>
      )}

      {devices === null ? <LoadingState label="Cargando dispositivos…" /> : devices.length === 0 ? (
        <div className="empty-state compact">
          <div className="empty-icon"><FontAwesomeIcon icon={faMicrochip} /></div>
          <strong>Sin dispositivos</strong>
          <p>{canManage ? 'Registra un dispositivo o usa el simulador para generar telemetría.' : 'Este hogar aún no tiene dispositivos.'}</p>
        </div>
      ) : (
        <ul className="admin-list">
          {devices.map((device) => (
            <li key={device.id} className="admin-row">
              <div className="device-icon" aria-hidden="true"><FontAwesomeIcon icon={faMicrochip} /></div>
              <div className="admin-row-copy">
                <strong>{device.name}</strong>
                <span>{deviceTypeLabels[device.device_type] ?? device.device_type} · {device.room_name ?? 'Sin habitación'} · <code>{device.external_id}</code></span>
                <span>{formatLastSeen(device.last_seen_at)}</span>
              </div>
              <DeviceStatus status={device.status} />
              {canManage && (
                <div className="row-actions">
                  <button type="button" className="icon-button" aria-label={`Editar ${device.name}`}
                    onClick={() => { setErrors({}); setDraft({ id: device.id, name: device.name, external_id: device.external_id, device_type: device.device_type, room: device.room ? String(device.room) : '' }); }}>
                    <FontAwesomeIcon icon={faPen} />
                  </button>
                  <button type="button" className="icon-button danger" aria-label={`Eliminar ${device.name}`} onClick={() => setToDelete(device)}>
                    <FontAwesomeIcon icon={faTrash} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog open={toDelete !== null} title={`¿Eliminar «${toDelete?.name ?? ''}»?`} busy={busy}
        onCancel={() => setToDelete(null)} onConfirm={() => { if (toDelete) void remove(toDelete); }}>
        <p>Se eliminará también toda su telemetría histórica. Esta acción no se puede deshacer.</p>
      </ConfirmDialog>
    </section>
  );
}
