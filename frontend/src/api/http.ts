import type { Alert, AutomationRule, Paginated } from '../types/automation';
import type { AuthTokens, AuthUser } from '../types/auth';
import type { DashboardSummary } from '../types/dashboard';
import type { IotConfig, IotTopic } from '../types/iot';
import type { Recommendation } from '../types/recommendations';
import type { ReportOverview } from '../types/reports';
import type { ResourceHistory, ResourceMetric, ResourceSummary } from '../types/resources';
import type { SecurityEvent, SecurityMode, SecurityState } from '../types/security';

import { endSession, request, tokenStore } from './client';

export { ApiError, onSessionEnded, tokenStore } from './client';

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
  getDashboardSummary: () => request<DashboardSummary>('/dashboard/summary/'),
  getIotConfig: () => request<IotConfig>('/iot/config/'),
  getIotTopics: () => request<IotTopic[]>('/iot/topics/'),
  ingest: (externalId: string, payload: unknown) =>
    request(`/iot/ingest/${encodeURIComponent(externalId)}/`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  sendDeviceCommand: (id: number, payload: unknown) =>
    request(`/iot/devices/${id}/command/`, { method: 'POST', body: JSON.stringify(payload) }),
  getResourceSummary: (range: 'day' | 'week' | 'month' = 'day') =>
    request<ResourceSummary>(`/resources/summary/?range=${range}`),
  getResourceHistory: (metric: ResourceMetric, days = 30) =>
    request<ResourceHistory>(`/resources/history/?metric=${metric}&days=${days}`),
  getAlerts: () => request<Paginated<Alert>>('/automation/alerts/?status=OPEN'),
  resolveAlert: (id: number) => request<Alert>(`/automation/alerts/${id}/resolve/`, { method: 'POST' }),
  getAutomationRules: () => request<Paginated<AutomationRule>>('/automation/rules/'),
  executeAutomation: (id: number) => request(`/automation/rules/${id}/execute/`, { method: 'POST' }),
  getSecurityStates: () => request<SecurityState[]>('/security/states/'),
  setSecurityMode: (home: number, mode: SecurityMode) =>
    request<SecurityState>(`/security/states/${home}/`, {
      method: 'PATCH',
      body: JSON.stringify({ mode }),
    }),
  getSecurityEvents: () => request<Paginated<SecurityEvent>>('/security/events/'),
  getReportOverview: (days = 30) => request<ReportOverview>(`/reports/overview/?days=${days}`),
  getRecommendations: () => request<Paginated<Recommendation>>('/recommendations/'),
  refreshRecommendations: () =>
    request<Recommendation[]>('/recommendations/refresh/', { method: 'POST' }),
  dismissRecommendation: (id: number) =>
    request<Recommendation>(`/recommendations/${id}/dismiss/`, { method: 'POST' }),
  applyRecommendation: (id: number) =>
    request<Recommendation>(`/recommendations/${id}/apply/`, { method: 'POST' }),
  runSimulation: (steps = 10) =>
    request<{ home: number; steps: number; telemetryCreated: number; telemetryIds: number[] }>(
      '/simulator/run/',
      { method: 'POST', body: JSON.stringify({ steps }) },
    ),
};
