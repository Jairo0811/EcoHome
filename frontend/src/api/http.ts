import type { Alert, AutomationRule, Paginated } from '../types/automation';
import type { AuthTokens, AuthUser } from '../types/auth';
import type { DashboardSummary } from '../types/dashboard';
import type { Device, DeviceInput, Home, HomeInput, MemberRole, Membership, ResourceLimit, ResourceLimitInput, Room } from '../types/homes';
import type { IotConfig, IotTopic } from '../types/iot';
import type { Recommendation } from '../types/recommendations';
import type { ReportOverview } from '../types/reports';
import type { ResourceHistory, ResourceMetric, ResourceSummary } from '../types/resources';
import type { SecurityEvent, SecurityMode, SecurityState } from '../types/security';

import { endSession, rawRequest, request, tokenStore, ApiError } from './client';

export { ApiError, onSessionEnded, tokenStore } from './client';

type HomeScope = number | null | undefined;

/** Añade `home=<id>` (y otros parámetros) a una ruta. */
function withQuery(path: string, params: Record<string, string | number | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '') query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `${path}${path.includes('?') ? '&' : '?'}${text}` : path;
}

/** Recorre todas las páginas de un listado paginado de DRF. */
async function listAll<T>(path: string, maxPages = 20): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const data = await request<Paginated<T>>(withQuery(path, { page }));
    items.push(...data.results);
    if (!data.next) break;
  }
  return items;
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  login: (username: string, password: string) =>
    request<AuthTokens>(
      '/auth/token/',
      { method: 'POST', body: JSON.stringify({ username, password }) },
      false,
    ),
  register: (payload: { username: string; email: string; password: string }) =>
    request<AuthUser>('/auth/register/', { method: 'POST', body: JSON.stringify(payload) }, false),
  getMe: () => request<AuthUser>('/auth/me/'),
  /** Revoca el refresh token en el servidor (si es posible) y cierra la sesión local. */
  async logout() {
    const refresh = tokenStore.getRefresh();
    try {
      if (refresh) await request('/auth/logout/', { method: 'POST', body: JSON.stringify({ refresh }) }, false);
    } catch {
      // La sesión local se cierra aunque el servidor no responda.
    } finally {
      endSession('logout');
    }
  },
  getDashboardSummary: (home?: HomeScope) => request<DashboardSummary>(withQuery('/dashboard/summary/', { home })),

  // Hogares, habitaciones, miembros, dispositivos y límites
  listHomes: () => listAll<Home>('/homes/'),
  createHome: (input: HomeInput) => request<Home>('/homes/', json('POST', input)),
  updateHome: (id: number, input: Partial<HomeInput>) => request<Home>(`/homes/${id}/`, json('PATCH', input)),
  deleteHome: (id: number) => request<void>(`/homes/${id}/`, json('DELETE')),
  addMember: (home: number, username: string, role: MemberRole) =>
    request<Membership>(`/homes/${home}/members/`, json('POST', { username, role })),
  removeMember: (home: number, userId: number) => request<void>(`/homes/${home}/members/${userId}/`, json('DELETE')),
  listRooms: (home: number) => listAll<Room>(withQuery('/rooms/', { home })),
  createRoom: (home: number, name: string) => request<Room>('/rooms/', json('POST', { home, name })),
  updateRoom: (id: number, name: string) => request<Room>(`/rooms/${id}/`, json('PATCH', { name })),
  deleteRoom: (id: number) => request<void>(`/rooms/${id}/`, json('DELETE')),
  listDevices: (home: number) => listAll<Device>(withQuery('/devices/', { home })),
  createDevice: (input: DeviceInput) => request<Device>('/devices/', json('POST', input)),
  updateDevice: (id: number, input: Partial<DeviceInput>) => request<Device>(`/devices/${id}/`, json('PATCH', input)),
  deleteDevice: (id: number) => request<void>(`/devices/${id}/`, json('DELETE')),
  listLimits: (home: number) => listAll<ResourceLimit>(withQuery('/resources/limits/', { home })),
  createLimit: (input: ResourceLimitInput) => request<ResourceLimit>('/resources/limits/', json('POST', input)),
  updateLimit: (id: number, input: Partial<ResourceLimitInput>) => request<ResourceLimit>(`/resources/limits/${id}/`, json('PATCH', input)),
  deleteLimit: (id: number) => request<void>(`/resources/limits/${id}/`, json('DELETE')),

  /** Descarga el CSV con el token de sesión (un enlace directo no enviaría el JWT). */
  async downloadConsumptionCsv(home?: HomeScope, days = 90): Promise<{ blob: Blob; filename: string }> {
    const response = await rawRequest(withQuery('/reports/consumption.csv', { home, days }), { headers: { Accept: 'text/csv' } });
    if (!response.ok) throw new ApiError(`No se pudo generar el CSV (estado ${response.status}).`, response.status);
    const disposition = response.headers.get('Content-Disposition') ?? '';
    const filename = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? 'ecohome-consumo.csv';
    return { blob: await response.blob(), filename };
  },
  getIotConfig: () => request<IotConfig>('/iot/config/'),
  getIotTopics: () => request<IotTopic[]>('/iot/topics/'),
  ingest: (externalId: string, payload: unknown) =>
    request(`/iot/ingest/${encodeURIComponent(externalId)}/`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  sendDeviceCommand: (id: number, payload: unknown) =>
    request(`/iot/devices/${id}/command/`, { method: 'POST', body: JSON.stringify(payload) }),
  getResourceSummary: (range: 'day' | 'week' | 'month' = 'day', home?: HomeScope) =>
    request<ResourceSummary>(withQuery('/resources/summary/', { range, home })),
  getResourceHistory: (metric: ResourceMetric, days = 30, home?: HomeScope) =>
    request<ResourceHistory>(withQuery('/resources/history/', { metric, days, home })),
  getAlerts: (home?: HomeScope) => request<Paginated<Alert>>(withQuery('/automation/alerts/', { status: 'OPEN', home })),
  resolveAlert: (id: number) => request<Alert>(`/automation/alerts/${id}/resolve/`, { method: 'POST' }),
  getAutomationRules: (home?: HomeScope) => request<Paginated<AutomationRule>>(withQuery('/automation/rules/', { home })),
  setAutomationEnabled: (id: number, enabled: boolean) => request<AutomationRule>(`/automation/rules/${id}/`, json('PATCH', { enabled })),
  executeAutomation: (id: number) => request(`/automation/rules/${id}/execute/`, { method: 'POST' }),
  getSecurityStates: () => request<SecurityState[]>('/security/states/'),
  setSecurityMode: (home: number, mode: SecurityMode) =>
    request<SecurityState>(`/security/states/${home}/`, {
      method: 'PATCH',
      body: JSON.stringify({ mode }),
    }),
  getSecurityEvents: (home?: HomeScope) => request<Paginated<SecurityEvent>>(withQuery('/security/events/', { home })),
  getReportOverview: (days = 30, home?: HomeScope) => request<ReportOverview>(withQuery('/reports/overview/', { days, home })),
  getRecommendations: (home?: HomeScope) => request<Paginated<Recommendation>>(withQuery('/recommendations/', { home })),
  refreshRecommendations: () =>
    request<Recommendation[]>('/recommendations/refresh/', { method: 'POST' }),
  dismissRecommendation: (id: number) =>
    request<Recommendation>(`/recommendations/${id}/dismiss/`, { method: 'POST' }),
  applyRecommendation: (id: number) =>
    request<Recommendation>(`/recommendations/${id}/apply/`, { method: 'POST' }),
  runSimulation: (steps = 10, home?: HomeScope, createDemoDevices = false) =>
    request<{ home: number; steps: number; telemetryCreated: number; telemetryIds: number[]; demoDevicesCreated?: number }>(
      '/simulator/run/',
      json('POST', { steps, ...(home ? { home } : {}), ...(createDemoDevices ? { createDemoDevices: true } : {}) }),
    ),
};
