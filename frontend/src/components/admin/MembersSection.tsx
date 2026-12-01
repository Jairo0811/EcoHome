import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUserMinus } from '@fortawesome/free-solid-svg-icons';
import { useId, useState, type FormEvent } from 'react';

import { api } from '../../api/http';
import { roleLabels } from '../../context/HomeContext';
import type { Home, MemberRole, Membership } from '../../types/homes';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Notice, errorText, type NoticeState } from '../ui/Notice';
import { memberRoleOptions } from './labels';

type Props = { home: Home; canManage: boolean; onChanged: () => Promise<unknown> };

export function MembersSection({ home, canManage, onChanged }: Props) {
  const id = useId();
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<MemberRole>('MEMBER');
  const [toRemove, setToRemove] = useState<Membership | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      await onChanged();
      setNotice({ kind: 'success', message: success });
      return true;
    } catch (cause) {
      setNotice({ kind: 'error', message: errorText(cause, 'La operación no se completó.') });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!username.trim()) return setNotice({ kind: 'error', message: 'Escribe el nombre de usuario.' });
    if (await run(() => api.addMember(home.id, username.trim(), role), `${username.trim()} ahora es ${roleLabels[role].toLowerCase()}.`)) setUsername('');
  }

  return (
    <section aria-labelledby={`${id}-title`} className="admin-section">
      <div className="admin-section-heading">
        <h3 id={`${id}-title`}>Miembros y permisos</h3>
        <span className="device-count">{home.memberships.length + 1}</span>
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />
      <ul className="admin-list">
        <li className="admin-row">
          <div className="admin-row-copy"><strong>{home.owner}</strong><span>Acceso total, incluida la eliminación del hogar</span></div>
          <span className="role-badge role-owner">Propietario</span>
        </li>
        {home.memberships.map((member) => (
          <li key={member.id} className="admin-row">
            <div className="admin-row-copy"><strong>{member.username}</strong><span>{member.email || 'Sin correo'}</span></div>
            <span className={`role-badge role-${member.role.toLowerCase()}`}>{roleLabels[member.role]}</span>
            {canManage && (
              <div className="row-actions">
                <label className="sr-only" htmlFor={`${id}-role-${member.id}`}>Rol de {member.username}</label>
                <select id={`${id}-role-${member.id}`} value={member.role} disabled={busy}
                  onChange={(event) => void run(() => api.addMember(home.id, member.username, event.target.value as MemberRole), `Rol de ${member.username} actualizado.`)}>
                  {memberRoleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                <button type="button" className="icon-button danger" aria-label={`Quitar a ${member.username}`} onClick={() => setToRemove(member)}>
                  <FontAwesomeIcon icon={faUserMinus} />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {canManage && (
        <form className="inline-form" onSubmit={add}>
          <label className="form-field grow" htmlFor={`${id}-user`}>
            <span>Usuario existente</span>
            <input id={`${id}-user`} value={username} autoComplete="off" placeholder="nombre de usuario" onChange={(event) => setUsername(event.target.value)} />
          </label>
          <label className="form-field" htmlFor={`${id}-role`}>
            <span>Rol</span>
            <select id={`${id}-role`} value={role} onChange={(event) => setRole(event.target.value as MemberRole)}>
              {memberRoleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <button className="primary-button" type="submit" disabled={busy}>Añadir</button>
        </form>
      )}
      <dl className="role-legend">
        {memberRoleOptions.map((option) => (<div key={option.value}><dt>{option.label}</dt><dd>{option.help}</dd></div>))}
      </dl>
      <ConfirmDialog open={toRemove !== null} busy={busy} confirmLabel="Quitar acceso"
        title={`¿Quitar a ${toRemove?.username ?? ''} de este hogar?`}
        onCancel={() => setToRemove(null)}
        onConfirm={() => { const member = toRemove; if (member) void run(() => api.removeMember(home.id, member.user_id), `${member.username} ya no tiene acceso.`).then(() => setToRemove(null)); }}>
        <p>Perderá el acceso de inmediato. Puedes volver a invitarle cuando quieras.</p>
      </ConfirmDialog>
    </section>
  );
}
