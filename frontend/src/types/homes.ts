import type { DeviceStatus } from './dashboard';

export type HomeRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
export type MemberRole = Exclude<HomeRole, 'OWNER'>;

export type HomePermissions = { manage: boolean; operate: boolean; delete: boolean };

export type Room = { id: number; home: number; name: string; device_count: number; created_at: string };

export type Membership = { id: number; home: number; user_id: number; username: string; email: string; role: MemberRole; created_at: string };

export type Home = {
  id: number;
  owner: string;
  name: string;
  address: string;
  timezone: string;
  my_role: HomeRole | null;
  permissions: HomePermissions;
  device_count: number;
  created_at: string;
  updated_at: string;
  rooms: Room[];
  memberships: Membership[];
};

export type HomeInput = { name: string; address: string; timezone: string };

export type DeviceType = 'SMART_PLUG' | 'ENERGY_METER' | 'WATER_METER' | 'GAS_METER' | 'THERMOSTAT' | 'CAMERA' | 'DOOR_SENSOR' | 'MOTION_SENSOR' | 'LIGHT' | 'OTHER';

export type Device = {
  id: number;
  home: number;
  home_name: string;
  room: number | null;
  room_name: string | null;
  external_id: string;
  name: string;
  device_type: DeviceType;
  status: DeviceStatus;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
};

export type DeviceInput = { home: number; room: number | null; external_id: string; name: string; device_type: DeviceType };

export type ResourceLimit = {
  id: number;
  home: number;
  metric: 'ENERGY_KWH' | 'WATER_L' | 'GAS_M3';
  daily_limit: string;
  warning_percent: number;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type ResourceLimitInput = Pick<ResourceLimit, 'home' | 'metric' | 'daily_limit' | 'warning_percent' | 'active'>;
