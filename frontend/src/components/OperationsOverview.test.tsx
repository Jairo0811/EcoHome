import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OperationsOverview } from './OperationsOverview';
import { useOperations } from '../hooks/useOperations';

vi.mock('../hooks/useOperations', () => ({ useOperations: vi.fn() }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function setup(props: { canManage: boolean; canOperate: boolean }) {
  vi.mocked(useOperations).mockReturnValue({
    alerts: [{ id: 1, home: 1, device: null, device_name: null, alert_type: 'AUTOMATION', severity: 'WARNING', status: 'OPEN', title: 'Consumo alto', message: '', created_at: '2026-11-30T10:00:00Z', resolved_at: null }],
    rules: [{ id: 2, home: 1, name: 'Aviso energía', enabled: true, trigger_type: 'RESOURCE_THRESHOLD', trigger_config: {}, action_type: 'CREATE_ALERT', action_config: {}, last_triggered_at: null }],
    loading: false, error: null, resolve: vi.fn(), execute: vi.fn(), toggle: vi.fn(),
  });
  render(<OperationsOverview homeId={1} {...props} />);
}

describe('OperationsOverview según el rol', () => {
  it('VIEWER solo consulta: sin botones que provoquen 403', () => {
    setup({ canManage: false, canOperate: false });
    expect(screen.getByText('Consumo alto')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Resolver' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ejecutar' })).toBeNull();
    expect(screen.getByText('Umbral de consumo → crear alerta')).toBeTruthy();
  });

  it('MEMBER puede resolver alertas pero no ejecutar reglas', () => {
    setup({ canManage: false, canOperate: true });
    expect(screen.getByRole('button', { name: 'Resolver' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ejecutar' })).toBeNull();
  });

  it('ADMIN ve todas las acciones', () => {
    setup({ canManage: true, canOperate: true });
    expect(screen.getByRole('button', { name: 'Ejecutar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeTruthy();
  });
});
