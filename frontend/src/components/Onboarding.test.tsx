import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from '../api/http';
import type { Home } from '../types/homes';
import { Onboarding } from './Onboarding';

vi.mock('../api/http', async (original) => ({
  ...(await original<typeof import('../api/http')>()),
  api: { createHome: vi.fn(), createRoom: vi.fn(), runSimulation: vi.fn() },
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Onboarding', () => {
  it('guía al usuario sin hogares hasta el dashboard', async () => {
    const user = userEvent.setup();
    const home = { id: 5, name: 'Mi casa' } as Home;
    const onFinished = vi.fn();
    vi.mocked(api.createHome).mockResolvedValue(home);
    vi.mocked(api.createRoom).mockResolvedValue({ id: 1, home: 5, name: 'Sala', device_count: 0, created_at: '' });
    vi.mocked(api.runSimulation).mockResolvedValue({ home: 5, steps: 10, telemetryCreated: 30, telemetryIds: [], demoDevicesCreated: 3 });

    render(<Onboarding displayName="Jairo" onFinished={onFinished} onLogout={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Crear hogar' }));
    expect((await screen.findByRole('alert')).textContent).toContain('obligatorio');
    expect(api.createHome).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Nombre del hogar/), 'Mi casa');
    await user.click(screen.getByRole('button', { name: 'Crear hogar' }));
    await waitFor(() => expect(api.createHome).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mi casa' })));

    await user.click(await screen.findByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(api.createRoom).toHaveBeenCalledTimes(2));

    await user.click(await screen.findByRole('button', { name: /Generar datos de demostración/ }));
    expect(await screen.findByText(/3 medidores de demostración y 30 lecturas/)).toBeTruthy();
    expect(api.runSimulation).toHaveBeenCalledWith(10, 5, true);

    await user.click(screen.getByRole('button', { name: 'Ir al dashboard' }));
    expect(onFinished).toHaveBeenCalledWith(home);
  });
});
