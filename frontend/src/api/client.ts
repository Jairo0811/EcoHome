import type { AuthTokens } from '../types/auth';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
export const ACCESS_KEY = 'ecohome.access';
export const REFRESH_KEY = 'ecohome.refresh';
const REFRESH_LOCK = 'ecohome-token-refresh';
/** Renovar el access token si le quedan menos de estos segundos. */
const EXPIRY_SKEW_SECONDS = 30;

let sessionRevision = 0;

function writeTokens(tokens: AuthTokens) {
  localStorage.setItem(ACCESS_KEY, tokens.access);
  localStorage.setItem(REFRESH_KEY, tokens.refresh);
}

export const tokenStore = {
  getAccess: () => localStorage.getItem(ACCESS_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  set(tokens: AuthTokens) {
    sessionRevision += 1;
    writeTokens(tokens);
  },
  clear() {
    sessionRevision += 1;
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string[]>;

  constructor(message: string, status: number, fieldErrors: Record<string, string[]> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export const SESSION_EXPIRED_MESSAGE = 'Tu sesión expiró. Inicia sesión de nuevo.';

export type SessionEndReason = 'expired' | 'logout';
type SessionListener = (reason: SessionEndReason) => void;
const sessionListeners = new Set<SessionListener>();

/** Suscribe a cierres de sesión (expiración o logout). Devuelve la función para desuscribir. */
export function onSessionEnded(listener: SessionListener): () => void {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}

export function endSession(reason: SessionEndReason) {
  tokenStore.clear();
  sessionListeners.forEach((listener) => listener(reason));
}

/** Lee el claim `exp` (segundos) sin verificar la firma; solo para decidir cuándo renovar. */
export function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '='));
    const exp = (JSON.parse(json) as { exp?: unknown }).exp;
    return typeof exp === 'number' ? exp : null;
  } catch {
    return null;
  }
}

export function isExpiring(token: string, now = Date.now()): boolean {
  const exp = tokenExpiry(token);
  return exp !== null && exp * 1000 - now < EXPIRY_SKEW_SECONDS * 1000;
}

let refreshInFlight: { revision: number; promise: Promise<string | null> } | null = null;

function assertSession(revision: number, expectedRefresh: string | null) {
  if (sessionRevision !== revision || (expectedRefresh && !tokenStore.getRefresh())) {
    throw new ApiError('La sesión cambió durante la solicitud.', 401);
  }
}

async function performRefresh(rejectedAccess: string | null, revision: number, refresh: string | null): Promise<string | null> {
  assertSession(revision, refresh);
  if (tokenStore.getRefresh() !== refresh) {
    throw new ApiError('La sesión cambió durante la renovación.', 401);
  }
  const stored = tokenStore.getAccess();
  if (stored && stored !== rejectedAccess && !isExpiring(stored)) return stored;
  if (!refresh) return null;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/token/refresh/`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    });
  } catch {
    throw new ApiError('No se pudo conectar con el servidor de EcoHome.', 0);
  }
  assertSession(revision, refresh);
  if (tokenStore.getRefresh() !== refresh) {
    throw new ApiError('La sesión cambió durante la renovación.', 401);
  }
  if (!response.ok) {
    if ([400, 401, 403].includes(response.status)) return null;
    throw new ApiError('No se pudo renovar la sesión temporalmente. Reintenta.', response.status);
  }
  const data = await response.json() as Partial<AuthTokens>;
  assertSession(revision, refresh);
  if (tokenStore.getRefresh() !== refresh) {
    throw new ApiError('La sesión cambió durante la renovación.', 401);
  }
  if (!data.access) throw new ApiError('Respuesta de renovación inválida.', 502);
  writeTokens({ access: data.access, refresh: data.refresh ?? refresh });
  return data.access;
}

/** Una renovación por sesión, sin restaurar credenciales tras un logout. */
export function refreshAccessToken(rejectedAccess: string | null = tokenStore.getAccess()): Promise<string | null> {
  const revision = sessionRevision;
  if (!refreshInFlight || refreshInFlight.revision !== revision) {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    const refresh = tokenStore.getRefresh();
    const run = () => performRefresh(rejectedAccess, revision, refresh);
    const promise = (locks ? locks.request(REFRESH_LOCK, run) : run()).finally(() => {
      if (refreshInFlight?.promise === promise) refreshInFlight = null;
    });
    refreshInFlight = { revision, promise };
  }
  return refreshInFlight.promise;
}

function errorMessage(status: number, payload: unknown): { message: string; fieldErrors: Record<string, string[]> } {
  const fieldErrors: Record<string, string[]> = {};
  let message = `EcoHome API respondió con estado ${status}`;
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const record = payload as Record<string, unknown>;
    if (typeof record.detail === 'string' && record.detail.trim()) message = record.detail;
    const source = record.errors && typeof record.errors === 'object' ? record.errors as Record<string, unknown> : record;
    for (const [field, value] of Object.entries(source)) {
      if (field === 'detail') continue;
      const list = Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : typeof value === 'string' ? [value] : [];
      if (list.length) fieldErrors[field] = list;
    }
    if (typeof record.detail !== 'string') {
      const first = Object.values(fieldErrors)[0]?.[0];
      if (first) message = first;
    }
  }
  if (status === 429) message = 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.';
  return { message, fieldErrors };
}

async function send(path: string, init: RequestInit, auth: boolean, access: string | null): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (auth && access) headers.set('Authorization', `Bearer ${access}`);
  try {
    return await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError('No se pudo conectar con el servidor de EcoHome.', 0);
  }
}

/**
 * Envía una solicitud autenticada. Si el access token venció, lo renueva una vez
 * (compartiendo la renovación entre solicitudes concurrentes) y reintenta una sola
 * vez; si la renovación falla, cierra la sesión.
 */
export async function rawRequest(path: string, init: RequestInit = {}, auth = true): Promise<Response> {
  const revision = sessionRevision;
  const initialRefresh = auth ? tokenStore.getRefresh() : null;
  let access = auth ? tokenStore.getAccess() : null;
  let refreshed = false;
  if (auth && initialRefresh && (!access || isExpiring(access))) {
    access = await refreshAccessToken(access);
    assertSession(revision, initialRefresh);
    if (!access) {
      endSession('expired');
      throw new ApiError(SESSION_EXPIRED_MESSAGE, 401);
    }
    refreshed = true;
  }

  let response = await send(path, init, auth, access);
  if (auth) assertSession(revision, initialRefresh);
  if (auth && response.status === 401 && !refreshed && tokenStore.getRefresh()) {
    const renewed = await refreshAccessToken(access);
    assertSession(revision, initialRefresh);
    if (!renewed) {
      endSession('expired');
      throw new ApiError(SESSION_EXPIRED_MESSAGE, 401);
    }
    response = await send(path, init, auth, renewed);
    assertSession(revision, initialRefresh);
  }
  if (auth && response.status === 401) {
    endSession('expired');
    throw new ApiError(SESSION_EXPIRED_MESSAGE, 401);
  }
  return response;
}

export async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const response = await rawRequest(path, init, auth);
  if (!response.ok) {
    if (path === '/auth/token/' && response.status === 401) {
      throw new ApiError('Usuario o contraseña incorrectos.', 401);
    }
    let payload: unknown = null;
    try {
      payload = await response.clone().json();
    } catch {
      // Respuesta sin JSON utilizable: se mantiene el mensaje genérico.
    }
    const { message, fieldErrors } = errorMessage(response.status, payload);
    throw new ApiError(message, response.status, fieldErrors);
  }
  if (response.status === 204 || response.status === 205) return undefined as T;
  return response.json() as Promise<T>;
}
