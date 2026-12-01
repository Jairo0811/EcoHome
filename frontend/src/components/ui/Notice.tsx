export type NoticeState = { kind: 'success' | 'error'; message: string } | null;

/** Mensaje de resultado anunciado a lectores de pantalla. */
export function Notice({ notice, onClose }: { notice: NoticeState; onClose?: () => void }) {
  if (!notice) return <div role="status" aria-live="polite" className="sr-only" />;
  return (
    <div role={notice.kind === 'error' ? 'alert' : 'status'} aria-live="polite" className={`notice notice-${notice.kind}`}>
      <span>{notice.message}</span>
      {onClose && <button type="button" className="notice-close" onClick={onClose} aria-label="Cerrar mensaje">×</button>}
    </div>
  );
}

export function errorText(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}
