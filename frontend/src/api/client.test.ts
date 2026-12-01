import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, SESSION_EXPIRED_MESSAGE, isExpiring, endSession, onSessionEnded, request, tokenStore } from './client';

function jwt(expSecondsFromNow: number): string {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + expSecondsFromNow }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `header.${payload}.firma`;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const fetchMock = vi.fn<typeof fetch>();

function calls(path: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path));
}

describe('cliente HTTP con renovación JWT', () => {
  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renueva una sola vez para solicitudes concurrentes y las reintenta', async () => {
    const stale = jwt(600);
    const fresh = jwt(1800);
    tokenStore.set({ access: stale, refresh: 'r1' });
    fetchMock.mockImplementation(async (url, init) => {
      const path = String(url);
      if (path.endsWith('/auth/token/refresh/')) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return json(200, { access: fresh, refresh: 'r2' });
      }
      const auth = new Headers(init?.headers).get('Authorization');
      return auth === `Bearer ${fresh}` ? json(200, { ok: path }) : json(401, { detail: 'Token inválido' });
    });

    const results = await Promise.all([request('/a/'), request('/b/'), request('/c/')]);

    expect(results).toEqual([{ ok: '/api/v1/a/' }, { ok: '/api/v1/b/' }, { ok: '/api/v1/c/' }]);
    expect(calls('/auth/token/refresh/')).toHaveLength(1);
    expect(tokenStore.getAccess()).toBe(fresh);
    expect(tokenStore.getRefresh()).toBe('r2');
  });

  it('cierra la sesión si el refresh es rechazado, sin ciclos', async () => {
    tokenStore.set({ access: jwt(600), refresh: 'revocado' });
    const listener = vi.fn();
    const unsubscribe = onSessionEnded(listener);
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('/auth/token/refresh/') ? json(401, { detail: 'Token en lista negra' }) : json(401, {}),
    );

    await expect(request('/homes/')).rejects.toThrow(SESSION_EXPIRED_MESSAGE);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenCalledWith('expired');
    expect(tokenStore.getAccess()).toBeNull();
    unsubscribe();
  });

  it('reintenta solo una vez aunque el token renovado también sea rechazado', async () => {
    tokenStore.set({ access: jwt(600), refresh: 'r1' });
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('/auth/token/refresh/') ? json(200, { access: jwt(1800), refresh: 'r2' }) : json(401, {}),
    );

    await expect(request('/homes/')).rejects.toMatchObject({ status: 401 });

    expect(calls('/homes/')).toHaveLength(2);
    expect(calls('/auth/token/refresh/')).toHaveLength(1);
    expect(tokenStore.getRefresh()).toBeNull();
  });

  it('renueva de forma preventiva un access token a punto de vencer', async () => {
    const fresh = jwt(1800);
    tokenStore.set({ access: jwt(5), refresh: 'r1' });
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('/auth/token/refresh/') ? json(200, { access: fresh, refresh: 'r2' }) : json(200, { ok: true }),
    );

    await request('/dashboard/summary/');

    const [, init] = calls('/dashboard/summary/')[0];
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${fresh}`);
  });

  it('no cierra la sesión ante un error de red durante la renovación', async () => {
    tokenStore.set({ access: jwt(600), refresh: 'r1' });
    fetchMock.mockImplementation(async (url) => {
      if (String(url).endsWith('/auth/token/refresh/')) throw new TypeError('Failed to fetch');
      return json(401, {});
    });

    await expect(request('/homes/')).rejects.toMatchObject({ status: 0 });
    expect(tokenStore.getRefresh()).toBe('r1');
  });

  it.each([429, 500, 503])('conserva los tokens si refresh responde %s', async (status) => {
    const access = jwt(600);
    tokenStore.set({ access, refresh: 'r1' });
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('/auth/token/refresh/') ? json(status, {}) : json(401, {}),
    );
    await expect(request('/homes/')).rejects.toMatchObject({ status });
    expect(tokenStore.getAccess()).toBe(access);
    expect(tokenStore.getRefresh()).toBe('r1');
    expect(calls('/auth/token/refresh/')).toHaveLength(1);
  });

  it('no restaura tokens si se cierra sesión durante el refresh', async () => {
    tokenStore.set({ access: jwt(5), refresh: 'r1' });
    let complete!: (response: Response) => void;
    let started!: () => void;
    const pending = new Promise<Response>((resolve) => { complete = resolve; });
    const ready = new Promise<void>((resolve) => { started = resolve; });
    fetchMock.mockImplementation(async () => { started(); return pending; });
    const result = request('/homes/').catch((error: unknown) => error);
    await ready;
    endSession('logout');
    complete(json(200, { access: jwt(1800) }));
    expect(await result).toMatchObject({ status: 401 });
    expect(tokenStore.getAccess()).toBeNull();
    expect(tokenStore.getRefresh()).toBeNull();
    expect(calls('/homes/')).toHaveLength(0);
  });

  it('no sobrescribe una sesión nueva con una renovación anterior', async () => {
    tokenStore.set({ access: jwt(5), refresh: 'old' });
    let complete!: (response: Response) => void;
    let started!: () => void;
    const pending = new Promise<Response>((resolve) => { complete = resolve; });
    const ready = new Promise<void>((resolve) => { started = resolve; });
    fetchMock.mockImplementation(async () => { started(); return pending; });
    const result = request('/homes/').catch((error: unknown) => error);
    await ready;
    const access = jwt(900);
    tokenStore.set({ access, refresh: 'new' });
    complete(json(200, { access: jwt(1800) }));
    expect(await result).toMatchObject({ status: 401 });
    expect(tokenStore.getAccess()).toBe(access);
    expect(tokenStore.getRefresh()).toBe('new');
  });

  it('las credenciales incorrectas no disparan la renovación', async () => {
    fetchMock.mockResolvedValue(json(401, { detail: 'No active account' }));
    await expect(request('/auth/token/', { method: 'POST', body: '{}' }, false)).rejects.toThrow('Usuario o contraseña incorrectos.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('expone errores de validación por campo', async () => {
    tokenStore.set({ access: jwt(600), refresh: 'r1' });
    fetchMock.mockResolvedValue(json(400, { name: ['El nombre del hogar es obligatorio.'] }));
    const error = await request('/homes/', { method: 'POST', body: '{}' }).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe('El nombre del hogar es obligatorio.');
    expect((error as ApiError).fieldErrors).toEqual({ name: ['El nombre del hogar es obligatorio.'] });
  });

  it('detecta la expiración a partir del claim exp', () => {
    expect(isExpiring(jwt(10))).toBe(true);
    expect(isExpiring(jwt(600))).toBe(false);
    expect(isExpiring('no-es-jwt')).toBe(false);
  });
});
