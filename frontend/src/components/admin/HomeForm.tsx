import { useId, useState, type FormEvent } from 'react';

import { ApiError } from '../../api/http';
import type { HomeInput } from '../../types/homes';
import { browserTimezone, timezoneOptions } from './labels';

type Props = {
  initial?: Partial<HomeInput>;
  submitLabel: string;
  disabled?: boolean;
  onSubmit: (input: HomeInput) => Promise<void>;
};

export function HomeForm({ initial, submitLabel, disabled = false, onSubmit }: Props) {
  const id = useId();
  const [name, setName] = useState(initial?.name ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [timezone, setTimezone] = useState(initial?.timezone ?? browserTimezone());
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setErrors({ name: ['El nombre del hogar es obligatorio.'] });
      return;
    }
    setSubmitting(true);
    setErrors({});
    try {
      await onSubmit({ name: name.trim(), address: address.trim(), timezone });
    } catch (cause) {
      setErrors(cause instanceof ApiError && Object.keys(cause.fieldErrors).length ? cause.fieldErrors : { form: [cause instanceof Error ? cause.message : 'No se pudo guardar.'] });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="admin-form" onSubmit={submit} noValidate aria-busy={submitting}>
      <label className="form-field" htmlFor={`${id}-name`}>
        <span>Nombre del hogar *</span>
        <input id={`${id}-name`} value={name} maxLength={120} required disabled={disabled}
          onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? `${id}-name-error` : undefined} />
        {errors.name && <small id={`${id}-name-error`} className="field-error" role="alert">{errors.name[0]}</small>}
      </label>
      <label className="form-field" htmlFor={`${id}-address`}>
        <span>Dirección (opcional)</span>
        <input id={`${id}-address`} value={address} maxLength={255} disabled={disabled} onChange={(event) => setAddress(event.target.value)} />
      </label>
      <label className="form-field" htmlFor={`${id}-tz`}>
        <span>Zona horaria</span>
        <select id={`${id}-tz`} value={timezone} disabled={disabled} onChange={(event) => setTimezone(event.target.value)} aria-invalid={Boolean(errors.timezone)}>
          {timezoneOptions(timezone).map((zone) => <option key={zone} value={zone}>{zone}</option>)}
        </select>
        {errors.timezone && <small className="field-error">{errors.timezone[0]}</small>}
      </label>
      {errors.form && <p className="field-error" role="alert">{errors.form[0]}</p>}
      {!disabled && (
        <div className="form-actions">
          <button className="primary-button" type="submit" disabled={submitting}>{submitting ? 'Guardando…' : submitLabel}</button>
        </div>
      )}
    </form>
  );
}
