import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from '../../api/http';
import type { Home } from '../../types/homes';
import { RoomsSection } from './RoomsSection';

vi.mock('../../api/http', async (original) => ({
  ...(await original<typeof import('../../api/http')>()),
  api: { listRooms: vi.fn(), createRoom: vi.fn(), updateRoom: vi.fn(), deleteRoom: vi.fn() },
}));

const home = { id: 3, name: 'Casa' } as Home;

beforeEach(() => {
  vi.mocked(api.listRooms).mockResolvedValue([{ id: 9, home: 3, name: 'Sala', device_count: 2, created_at: '' }]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('RoomsSection', () => {
  it('oculta los controles de edición sin permisos de gestión', async () => {
    render(<RoomsSection home={home} canManage={false} onChanged={vi.fn()} />);
    expect(await screen.findByText('Sala')).toBeTruthy();
    expect(screen.queryByLabelText('Nueva habitación')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Eliminar Sala' })).toBeNull();
  });

  it('crea una habitación y muestra confirmación', async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    vi.mocked(api.createRoom).mockResolvedValue({ id: 10, home: 3, name: 'Cocina', device_count: 0, created_at: '' });
    render(<RoomsSection home={home} canManage onChanged={onChanged} />);
    await screen.findByText('Sala');
    await user.type(screen.getByLabelText('Nueva habitación'), 'Cocina');
    await user.click(screen.getByRole('button', { name: 'Añadir' }));
    await waitFor(() => expect(api.createRoom).toHaveBeenCalledWith(3, 'Cocina'));
    expect((await screen.findByRole('status')).textContent).toContain('Cocina');
    expect(onChanged).toHaveBeenCalled();
  });

  it('pide confirmación antes de eliminar', async () => {
    const user = userEvent.setup();
    vi.mocked(api.deleteRoom).mockResolvedValue(undefined);
    render(<RoomsSection home={home} canManage onChanged={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Eliminar Sala' }));
    expect(api.deleteRoom).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(api.deleteRoom).toHaveBeenCalledWith(9));
  });

  it('muestra el error del servidor', async () => {
    const user = userEvent.setup();
    vi.mocked(api.createRoom).mockRejectedValue(new Error('No tienes permisos para modificar habitaciones en este hogar.'));
    render(<RoomsSection home={home} canManage onChanged={vi.fn()} />);
    await screen.findByText('Sala');
    await user.type(screen.getByLabelText('Nueva habitación'), 'Patio');
    await user.click(screen.getByRole('button', { name: 'Añadir' }));
    expect((await screen.findByRole('alert')).textContent).toContain('No tienes permisos');
  });
});
