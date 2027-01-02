import type { AuthRole } from './types';

export const ADMIN_ACCOUNT_RESTRICTED_CODE = 'ADMIN_ACCOUNT_RESTRICTED';
export const ADMIN_ACCOUNT_RESTRICTED_MESSAGE =
  'Conta administrativa não pode registrar hábitos. Troque para seu perfil pessoal.';

export function isResidentAllowedPath(pathname: string): boolean {
  if (pathname === '/inara/morador') return true;
  if (
    pathname === '/api/auth/me' ||
    pathname === '/api/auth/logout' ||
    pathname === '/api/auth/change-pin'
  ) {
    return true;
  }
  if (pathname === '/api/appearance') return true;
  if (pathname === '/api/inara/morador' || pathname.startsWith('/api/inara/morador/')) return true;
  if (pathname === '/api/events' || pathname.startsWith('/api/events/')) return true;
  if (pathname.startsWith('/api/household/')) return true;
  return false;
}

export function isAdminAllowedPath(pathname: string): boolean {
  if (
    pathname === '/ajustes' ||
    pathname === '/ajustes/admin' ||
    pathname === '/ajustes/dados' ||
    pathname === '/ajustes/aparencia' ||
    pathname === '/ajustes/geral' ||
    pathname === '/ia'
  ) {
    return true;
  }

  if (pathname === '/api/admin' || pathname.startsWith('/api/admin/')) return true;
  if (pathname.startsWith('/api/auth/')) return true;
  if (pathname === '/api/appearance') return true;
  if (pathname === '/api/export') return true;
  if (pathname === '/api/system/status') return true;
  if (pathname === '/api/ai' || pathname.startsWith('/api/ai/')) return true;
  if (pathname === '/api/settings') return true;
  if (pathname.startsWith('/api/cron/')) return true;

  return false;
}

export type PersonalUserCheckResult =
  | { ok: true }
  | { ok: false; status: 401 | 403; error: string; code: string };

export function requirePersonalUser(
  session: { role: AuthRole } | { user: { role: AuthRole } } | null | undefined
): PersonalUserCheckResult {
  const role =
    session && 'user' in session ? session.user?.role : session?.role;

  if (!role) {
    return {
      ok: false,
      status: 401,
      error: 'Sessão inválida ou expirada.',
      code: 'UNAUTHENTICATED',
    };
  }

  if (role === 'admin') {
    return {
      ok: false,
      status: 403,
      error: ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
      code: ADMIN_ACCOUNT_RESTRICTED_CODE,
    };
  }

  if (role === 'restricted_resident') {
    return {
      ok: false,
      status: 403,
      error: 'Acesso limitado às tarefas da casa.',
      code: 'RESIDENT_RESTRICTED',
    };
  }

  return { ok: true };
}

export function canAccessInaraResidentApi(user: {
  role: AuthRole;
  inHousehold: boolean;
}): boolean {
  if (user.role === 'admin') return false;
  return user.role === 'restricted_resident' && user.inHousehold === true;
}

export function canAccessInaraFullApi(user: {
  role: AuthRole;
  inHousehold: boolean;
}): boolean {
  if (user.role === 'restricted_resident' || user.role === 'admin') return false;
  return user.role === 'full_user' && user.inHousehold === true;
}
