import type { DeviceType, MemberRole, ResourceLimit } from '../../types/homes';

export const deviceTypeLabels: Record<DeviceType, string> = {
  LIGHT: 'Iluminación',
  THERMOSTAT: 'Termostato',
  CAMERA: 'Cámara',
  SMART_PLUG: 'Enchufe inteligente',
  ENERGY_METER: 'Medidor eléctrico',
  WATER_METER: 'Medidor de agua',
  GAS_METER: 'Medidor de gas',
  MOTION_SENSOR: 'Sensor de movimiento',
  DOOR_SENSOR: 'Sensor de puerta',
  OTHER: 'Otro',
};

export const metricLabels: Record<ResourceLimit['metric'], { label: string; unit: string }> = {
  ENERGY_KWH: { label: 'Energía', unit: 'kWh' },
  WATER_L: { label: 'Agua', unit: 'L' },
  GAS_M3: { label: 'Gas', unit: 'm³' },
};

export const memberRoleOptions: Array<{ value: MemberRole; label: string; help: string }> = [
  { value: 'ADMIN', label: 'Administrador', help: 'Configura el hogar, dispositivos y miembros.' },
  { value: 'MEMBER', label: 'Miembro', help: 'Consulta todo y atiende alertas.' },
  { value: 'VIEWER', label: 'Solo lectura', help: 'Solo consulta información.' },
];

export const COMMON_TIMEZONES = [
  'America/Santo_Domingo', 'America/Puerto_Rico', 'America/New_York', 'America/Chicago', 'America/Denver',
  'America/Los_Angeles', 'America/Mexico_City', 'America/Bogota', 'America/Lima', 'America/Caracas',
  'America/Santiago', 'America/Argentina/Buenos_Aires', 'America/Sao_Paulo', 'Europe/Madrid', 'UTC',
];

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Santo_Domingo';
  } catch {
    return 'America/Santo_Domingo';
  }
}

export function timezoneOptions(current?: string): string[] {
  const options = new Set([...COMMON_TIMEZONES, browserTimezone()]);
  if (current) options.add(current);
  return [...options].sort();
}

export function formatLastSeen(value: string | null): string {
  if (!value) return 'Nunca ha enviado datos';
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'Hace unos segundos';
  if (seconds < 3600) return `Hace ${Math.round(seconds / 60)} min`;
  if (seconds < 86400) return `Hace ${Math.round(seconds / 3600)} h`;
  return new Date(value).toLocaleString('es-DO');
}
