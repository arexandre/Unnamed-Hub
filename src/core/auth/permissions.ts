import type { AuthRole } from './types';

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

export function canAccessInaraResidentApi(user: {
  role: AuthRole;
  inHousehold: boolean;
}): boolean {
  if (user.role === 'admin') return true;
  return user.role === 'restricted_resident' && user.inHousehold === true;
}

export function canAccessInaraFullApi(user: {
  role: AuthRole;
  inHousehold: boolean;
}): boolean {
  if (user.role === 'restricted_resident') return false;
  return user.role === 'admin' || user.inHousehold === true;
}
