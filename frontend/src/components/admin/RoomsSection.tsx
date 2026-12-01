import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDoorOpen, faPen, faTrash } from '@fortawesome/free-solid-svg-icons';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { api } from '../../api/http';
import type { Home, Room } from '../../types/homes';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { LoadingState } from '../ui/LoadingState';
import { Notice, errorText, type NoticeState } from '../ui/Notice';

type Props = { home: Home; canManage: boolean; onChanged: () => void };

export function RoomsSection({ home, canManage, onChanged }: Props) {
  const id = useId();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [toDelete, setToDelete] = useState<Room | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);

  // Ignora respuestas de cargas anteriores (doble efecto en desarrollo o red lenta)
  // para que no sobrescriban lo que el usuario ya está editando.
  const loadGeneration = useRef(0);

  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    try {
      const data = await api.listRooms(home.id);
      if (generation !== loadGeneration.current) return;
      setRooms(data);
    } catch (cause) {
      if (generation !== loadGeneration.current) return;
      setRooms([]);
      setNotice({ kind: 'error', message: errorText(cause, 'No se pudieron cargar las habitaciones.') });
    }
  }, [home.id]);

  useEffect(() => { setRooms(null); void load(); }, [load]);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      setNotice({ kind: 'success', message: success });
      await load();
      onChanged();
      return true;
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'La operación no se completó.') });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setNotice({ kind: 'error', message: 'Escribe el nombre de la habitación.' });
    if (await run(() => api.createRoom(home.id, name.trim()), `Habitación «${name.trim()}» creada.`)) setName('');
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing || !editing.name.trim()) return;
    if (await run(() => api.updateRoom(editing.id, editing.name.trim()), 'Habitación actualizada.')) setEditing(null);
  }

  return (
    <section aria-labelledby={`${id}-title`} className="admin-section">
      <div className="admin-section-heading">
        <h3 id={`${id}-title`}>Habitaciones</h3>
        <span className="device-count">{rooms?.length ?? '…'}</span>
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />
      {canManage && (
        <form className="inline-form" onSubmit={create}>
          <label className="form-field grow" htmlFor={`${id}-new`}>
            <span>Nueva habitación</span>
            <input id={`${id}-new`} value={name} maxLength={80} placeholder="Ej. Cocina" onChange={(event) => setName(event.target.value)} />
          </label>
          <button className="primary-button" type="submit" disabled={busy}>Añadir</button>
        </form>
      )}
      {rooms === null ? <LoadingState label="Cargando habitaciones…" /> : rooms.length === 0 ? (
        <div className="empty-state compact">
          <div className="empty-icon"><FontAwesomeIcon icon={faDoorOpen} /></div>
          <strong>Sin habitaciones</strong>
          <p>{canManage ? 'Crea habitaciones para organizar tus dispositivos.' : 'Este hogar aún no tiene habitaciones.'}</p>
        </div>
      ) : (
        <ul className="admin-list">
          {rooms.map((room) => (
            <li key={room.id} className="admin-row">
              {editing?.id === room.id ? (
                <form className="inline-form grow" onSubmit={saveEdit}>
                  <label className="form-field grow" htmlFor={`${id}-edit-${room.id}`}>
                    <span className="sr-only">Nombre de la habitación</span>
                    <input id={`${id}-edit-${room.id}`} value={editing.name} maxLength={80} autoFocus
                      onChange={(event) => setEditing({ id: room.id, name: event.target.value })} />
                  </label>
                  <button className="primary-button" type="submit" disabled={busy}>Guardar</button>
                  <button className="secondary-button" type="button" onClick={() => setEditing(null)}>Cancelar</button>
                </form>
              ) : (
                <>
                  <div className="admin-row-copy">
                    <strong>{room.name}</strong>
                    <span>{room.device_count} {room.device_count === 1 ? 'dispositivo' : 'dispositivos'}</span>
                  </div>
                  {canManage && (
                    <div className="row-actions">
                      <button type="button" className="icon-button" onClick={() => setEditing({ id: room.id, name: room.name })} aria-label={`Renombrar ${room.name}`}>
                        <FontAwesomeIcon icon={faPen} />
                      </button>
                      <button type="button" className="icon-button danger" onClick={() => setToDelete(room)} aria-label={`Eliminar ${room.name}`}>
                        <FontAwesomeIcon icon={faTrash} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        title={`¿Eliminar la habitación «${toDelete?.name ?? ''}»?`}
        busy={busy}
        onCancel={() => setToDelete(null)}
        onConfirm={() => { const room = toDelete; if (room) void run(() => api.deleteRoom(room.id), 'Habitación eliminada.').then(() => setToDelete(null)); }}
      >
        <p>Los dispositivos de esta habitación se conservarán, pero quedarán sin habitación asignada.</p>
      </ConfirmDialog>
    </section>
  );
}
