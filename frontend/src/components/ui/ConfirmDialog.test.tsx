import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConfirmDialog } from './ConfirmDialog';

afterEach(cleanup);

describe('ConfirmDialog', () => {
  it('no se muestra cerrado y se cancela con Escape', () => {
    const onCancel = vi.fn();
    const { rerender } = render(<ConfirmDialog open={false} title="¿Eliminar?" onConfirm={vi.fn()} onCancel={onCancel}>x</ConfirmDialog>);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    rerender(<ConfirmDialog open title="¿Eliminar?" onConfirm={vi.fn()} onCancel={onCancel}>x</ConfirmDialog>);
    expect(screen.getByRole('alertdialog', { name: '¿Eliminar?' })).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Cancelar');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalled();
  });

  it('exige escribir el texto de confirmación', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<ConfirmDialog open title="Borrar hogar" confirmText="Casa Playa" onConfirm={onConfirm} onCancel={vi.fn()}>x</ConfirmDialog>);
    const confirm = screen.getByRole('button', { name: 'Eliminar' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await user.type(screen.getByLabelText(/Escribe/), 'Casa Playa');
    expect(confirm.disabled).toBe(false);
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
