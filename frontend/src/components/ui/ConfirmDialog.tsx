import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

type Props = {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  /** Si se indica, el usuario debe escribir este texto para habilitar la confirmación. */
  confirmText?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Diálogo modal accesible para operaciones destructivas. */
export function ConfirmDialog({ open, title, children, confirmLabel = 'Eliminar', confirmText, busy = false, onConfirm, onCancel }: Props) {
  const titleId = useId();
  const inputId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement as HTMLElement | null;
    setTyped('');
    cancelRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCancel();
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input');
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus?.();
    };
  }, [open, onCancel]);

  if (!open) return null;
  const blocked = busy || (confirmText !== undefined && typed.trim() !== confirmText);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <div className="modal-card" role="alertdialog" aria-modal="true" aria-labelledby={titleId} ref={dialogRef}>
        <h2 id={titleId}>{title}</h2>
        <div className="modal-body">{children}</div>
        {confirmText !== undefined && (
          <label className="form-field" htmlFor={inputId}>
            <span>Escribe <strong>{confirmText}</strong> para confirmar</span>
            <input id={inputId} value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" />
          </label>
        )}
        <div className="modal-actions">
          <button ref={cancelRef} type="button" className="secondary-button" onClick={onCancel} disabled={busy}>Cancelar</button>
          <button type="button" className="danger-button" onClick={onConfirm} disabled={blocked}>
            {busy ? 'Procesando…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
