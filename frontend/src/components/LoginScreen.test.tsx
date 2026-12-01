import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LoginScreen } from './LoginScreen';

afterEach(cleanup);

describe('LoginScreen', () => {
  it('envía las credenciales introducidas por el usuario', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn().mockResolvedValue(undefined);

    render(<LoginScreen error={null} onLogin={onLogin} />);

    await user.type(screen.getByLabelText('Usuario'), 'jairo');
    await user.type(screen.getByLabelText('Contraseña'), 'secreto');
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

    await waitFor(() => {
      expect(onLogin).toHaveBeenCalledWith('jairo', 'secreto');
    });
  });

  it('muestra el error de autenticación recibido', () => {
    render(<LoginScreen error="Credenciales inválidas" onLogin={vi.fn()} />);

    expect(screen.getByRole('alert').textContent).toBe('Credenciales inválidas');
  });

  it('marca usuario y contraseña como campos obligatorios', () => {
    render(<LoginScreen error={null} onLogin={vi.fn()} />);

    const username = screen.getByLabelText('Usuario') as HTMLInputElement;
    const password = screen.getByLabelText('Contraseña') as HTMLInputElement;

    expect(username.required).toBe(true);
    expect(password.required).toBe(true);
  });
});

describe('LoginScreen · registro', () => {
  it('valida que las contraseñas coincidan y registra al usuario', async () => {
    const user = userEvent.setup();
    const onRegister = vi.fn().mockResolvedValue(undefined);
    render(<LoginScreen error={null} onLogin={vi.fn()} onRegister={onRegister} />);

    await user.click(screen.getByRole('button', { name: 'Crear una cuenta' }));
    await user.type(screen.getByLabelText('Usuario'), 'nuevo');
    await user.type(screen.getByLabelText('Correo electrónico'), 'nuevo@example.com');
    await user.type(screen.getByLabelText(/^Contraseña/), 'EcoHome2026!');
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'otra');
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(screen.getByRole('alert').textContent).toBe('Las contraseñas no coinciden.');
    expect(onRegister).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Confirmar contraseña'));
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'EcoHome2026!');
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    await waitFor(() => expect(onRegister).toHaveBeenCalledWith({ username: 'nuevo', email: 'nuevo@example.com', password: 'EcoHome2026!' }));
  });
});
