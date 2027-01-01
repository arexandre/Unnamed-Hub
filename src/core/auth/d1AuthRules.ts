import type { AuthRole } from './types';

export type D1AuthRole = 'admin' | 'user' | 'restricted_resident';

const VALID_D1_ROLES = new Set<D1AuthRole>(['admin', 'user', 'restricted_resident']);

export function toUsersTableRole(role: D1AuthRole | AuthRole): AuthRole {
  if (role === 'user') return 'full_user';
  return role;
}

export function toAuthUsersRole(role: D1AuthRole | AuthRole): D1AuthRole {
  if (role === 'full_user') return 'user';
  return role;
}

export function parseD1AuthRole(raw: unknown): D1AuthRole | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed === 'full_user') return 'user';
  if (VALID_D1_ROLES.has(trimmed as D1AuthRole)) return trimmed as D1AuthRole;
  return null;
}

export function normalizeUsername(
  raw: string
): { ok: true; username: string } | { ok: false; error: string } {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) {
    return { ok: false, error: 'Informe um nome de usuário.' };
  }
  if (/\s/.test(normalized)) {
    return { ok: false, error: 'O usuário não pode conter espaços.' };
  }
  if (!/^[a-z0-9._-]{2,32}$/.test(normalized)) {
    return {
      ok: false,
      error: 'Use de 2 a 32 caracteres: letras minúsculas, números, ponto, traço ou sublinhado.',
    };
  }
  return { ok: true, username: normalized };
}

export type HybridLoginMode =
  | { action: 'error_503'; code: string }
  | { action: 'verify_d1' }
  | { action: 'deny_inactive_d1' }
  | { action: 'verify_env' }
  | { action: 'deny_not_found' };

export function resolveHybridLoginMode(input: {
  activeD1UserCount: number;
  hasD1RecordForUsername: boolean;
  d1RecordActive: boolean;
  envSecretPresent: boolean;
  envSecretParseOk: boolean;
  envSecretErrorCode?: string;
}): HybridLoginMode {
  if (input.activeD1UserCount === 0 && !input.envSecretPresent) {
    return { action: 'error_503', code: 'MISSING_AUTH_USERS_SECRET' };
  }

  if (input.activeD1UserCount === 0 && input.envSecretPresent && !input.envSecretParseOk) {
    return {
      action: 'error_503',
      code: input.envSecretErrorCode ?? 'INVALID_AUTH_USERS_JSON',
    };
  }

  if (input.hasD1RecordForUsername) {
    return input.d1RecordActive
      ? { action: 'verify_d1' }
      : { action: 'deny_inactive_d1' };
  }

  if (input.envSecretParseOk) {
    return { action: 'verify_env' };
  }

  return { action: 'deny_not_found' };
}

export function canMutateD1AdminStatus(input: {
  targetCurrentRole: D1AuthRole;
  targetCurrentlyActive: boolean;
  activeD1AdminCount: number;
  operation: 'delete' | 'update';
  nextRole?: D1AuthRole;
  nextIsActive?: boolean;
}): { allowed: boolean; reason?: string } {
  const isLastActiveAdmin =
    input.targetCurrentRole === 'admin' &&
    input.targetCurrentlyActive &&
    input.activeD1AdminCount <= 1;

  if (!isLastActiveAdmin) {
    return { allowed: true };
  }

  const wouldRemove = input.operation === 'delete';
  const wouldDeactivate = input.nextIsActive === false;
  const wouldDemote = input.nextRole !== undefined && input.nextRole !== 'admin';

  if (wouldRemove || wouldDeactivate || wouldDemote) {
    return {
      allowed: false,
      reason: 'Não é possível remover, desativar ou rebaixar o último administrador ativo no banco.',
    };
  }

  return { allowed: true };
}
