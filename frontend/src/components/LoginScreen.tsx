import { FormEvent, useState } from 'react';

import ecohomeLogo from '../assets/branding/ecohome-logo-3d.png';

type RegisterPayload = { username: string; email: string; password: string };

type Props = {
  error: string | null;
  onLogin: (username: string, password: string) => Promise<void>;
  onRegister?: (payload: RegisterPayload) => Promise<void>;
};

export function LoginScreen({ error, onLogin, onRegister }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const registering = mode === 'register' && Boolean(onRegister);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLocalError(null);
    if (registering && password !== confirm) {
      setLocalError('Las contraseñas no coinciden.');
      return;
    }
    setSubmitting(true);
    try {
      if (registering && onRegister) await onRegister({ username: username.trim(), email: email.trim(), password });
      else await onLogin(username, password);
    } catch {
      // El hook de autenticación expone el mensaje en `error`.
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode() {
    setMode(registering ? 'login' : 'register');
    setLocalError(null);
    setConfirm('');
  }

  const message = localError ?? error;

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="login-title">
        <img className="auth-brand-logo" src={ecohomeLogo} alt="EcoHome Smart Living" />
        <h1 id="login-title">{registering ? 'Crea tu cuenta EcoHome' : 'Control inteligente para tu hogar'}</h1>
        <p className="subtitle">
          {registering ? 'Regístrate para configurar tu hogar y sus dispositivos.' : 'Inicia sesión para administrar hogares, dispositivos y consumo.'}
        </p>
        <form onSubmit={submit} className="auth-form" aria-busy={submitting}>
          <label>
            Usuario
            <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" maxLength={150} required />
          </label>
          {registering && (
            <label>
              Correo electrónico
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
            </label>
          )}
          <label>
            Contraseña
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={registering ? 'new-password' : 'current-password'}
              minLength={registering ? 8 : undefined}
              aria-describedby={registering ? 'password-help' : undefined}
              required
            />
            {registering && <small id="password-help" className="field-help">Mínimo 8 caracteres; evita contraseñas comunes o solo numéricas.</small>}
          </label>
          {registering && (
            <label>
              Confirmar contraseña
              <input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" required />
            </label>
          )}
          {message && <div className="auth-error" role="alert">{message}</div>}
          <button className="primary-button" type="submit" disabled={submitting}>
            {submitting ? (registering ? 'Creando cuenta…' : 'Ingresando…') : (registering ? 'Crear cuenta' : 'Iniciar sesión')}
          </button>
        </form>
        {onRegister && (
          <p className="auth-switch">
            {registering ? '¿Ya tienes cuenta?' : '¿Aún no tienes cuenta?'}{' '}
            <button type="button" className="link-button" onClick={switchMode}>
              {registering ? 'Inicia sesión' : 'Crear una cuenta'}
            </button>
          </p>
        )}
      </section>
    </main>
  );
}
