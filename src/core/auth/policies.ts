import {
  ALL_HUB_MODULE_KEYS,
  HUB_MODULE_MAP,
  type HubModuleKey,
} from '../modules/registry';

export const ALL_PERMISSION_MODULES = ALL_HUB_MODULE_KEYS;

export type PermissionModuleKey = HubModuleKey;

export const PERMISSION_MODULE_LABELS: Record<PermissionModuleKey, string> = Object.fromEntries(
  ALL_HUB_MODULE_KEYS.map((key) => [key, HUB_MODULE_MAP[key].label])
) as Record<PermissionModuleKey, string>;

export const DEFAULT_ALLOWED_MODULES: PermissionModuleKey[] = [
  ...ALL_PERMISSION_MODULES,
];

export const MODULE_DISABLED_BY_ADMIN_CODE = 'MODULE_DISABLED_BY_ADMIN';
export const MODULE_DISABLED_BY_ADMIN_MESSAGE =
  'Este módulo não está liberado para sua conta. Solicite ao administrador.';

export interface SystemPolicies {
  minPinAdmin: number;
  minPinUser: number;
  lockoutMaxAttempts: number;
  lockoutDurationMinutes: number;
  sessionDurationDays: number;
  ai_master_enabled: boolean;
  ai_daily_limit_per_user: number;
  ai_heartbeat_enabled: boolean;
}

export const DEFAULT_SYSTEM_POLICIES: SystemPolicies = {
  minPinAdmin: 8,
  minPinUser: 6,
  lockoutMaxAttempts: 5,
  lockoutDurationMinutes: 15,
  sessionDurationDays: 30,
  ai_master_enabled: true,
  ai_daily_limit_per_user: 12,
  ai_heartbeat_enabled: true,
};

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function readBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1) return true;
  if (value === 'false' || value === 0) return false;
  return fallback;
}

export function normalizeSystemPolicies(raw: unknown): SystemPolicies {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SYSTEM_POLICIES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    minPinAdmin: clampInt(obj.minPinAdmin, DEFAULT_SYSTEM_POLICIES.minPinAdmin, 8, 16),
    minPinUser: clampInt(obj.minPinUser, DEFAULT_SYSTEM_POLICIES.minPinUser, 6, 16),
    lockoutMaxAttempts: clampInt(
      obj.lockoutMaxAttempts,
      DEFAULT_SYSTEM_POLICIES.lockoutMaxAttempts,
      3,
      20
    ),
    lockoutDurationMinutes: clampInt(
      obj.lockoutDurationMinutes,
      DEFAULT_SYSTEM_POLICIES.lockoutDurationMinutes,
      1,
      240
    ),
    sessionDurationDays: clampInt(
      obj.sessionDurationDays,
      DEFAULT_SYSTEM_POLICIES.sessionDurationDays,
      1,
      90
    ),
    ai_master_enabled: readBool(
      obj.ai_master_enabled ?? obj.aiMasterEnabled,
      DEFAULT_SYSTEM_POLICIES.ai_master_enabled
    ),
    ai_daily_limit_per_user: clampInt(
      obj.ai_daily_limit_per_user ?? obj.aiDailyLimitPerUser,
      DEFAULT_SYSTEM_POLICIES.ai_daily_limit_per_user,
      1,
      200
    ),
    ai_heartbeat_enabled: readBool(
      obj.ai_heartbeat_enabled ?? obj.aiHeartbeatEnabled,
      DEFAULT_SYSTEM_POLICIES.ai_heartbeat_enabled
    ),
  };
}

const VALID_MODULE_SET = new Set<string>(ALL_PERMISSION_MODULES);

export function normalizeAllowedModules(raw: unknown): PermissionModuleKey[] {
  if (raw === null || raw === undefined) {
    return [...DEFAULT_ALLOWED_MODULES];
  }
  if (!Array.isArray(raw)) {
    return [...DEFAULT_ALLOWED_MODULES];
  }
  const seen = new Set<PermissionModuleKey>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_MODULE_SET.has(item)) {
      seen.add(item as PermissionModuleKey);
    }
  }
  return [...seen];
}

export function isModuleAllowedForUser(
  allowedModules: readonly string[] | null | undefined,
  moduleKey: PermissionModuleKey
): boolean {
  if (!allowedModules) return true;
  return allowedModules.includes(moduleKey);
}

export function validatePinWithPolicies(
  pin: string,
  role: 'admin' | 'user' | 'full_user' | 'restricted_resident',
  policies: SystemPolicies
): { valid: boolean; reason?: string } {
  if (!/^\d+$/.test(pin)) {
    return { valid: false, reason: 'O PIN deve conter apenas dígitos numéricos.' };
  }
  const minLength =
    role === 'admin' ? Math.max(8, policies.minPinAdmin) : Math.max(6, policies.minPinUser);
  if (pin.length < minLength) {
    const label = role === 'admin' ? 'administradores' : 'usuários';
    return {
      valid: false,
      reason: `O PIN para ${label} exige pelo menos ${minLength} dígitos.`,
    };
  }
  if (pin.length > 16) {
    return { valid: false, reason: 'O PIN deve ter no máximo 16 dígitos.' };
  }
  return { valid: true };
}
