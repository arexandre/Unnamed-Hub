import type { AuthRole } from './types';

export interface KnownProfile {
  username: string;
  displayName: string;
  role: AuthRole;
  lastLoginAt: string;
}

const KNOWN_PROFILES_KEY = 'hub_known_profiles_v1';
const VALID_ROLES = new Set<AuthRole>(['admin', 'full_user', 'restricted_resident']);

export function getProfileInitials(displayName: string, username = ''): string {
  const source = (displayName || username || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function getRoleLabel(role: AuthRole): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'restricted_resident':
      return 'Morador';
    default:
      return 'Usuário';
  }
}

export function loadKnownProfiles(): KnownProfile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KNOWN_PROFILES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const profiles: KnownProfile[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const username = typeof obj.username === 'string' ? obj.username.trim().toLowerCase() : '';
      const displayName =
        typeof obj.displayName === 'string' && obj.displayName.trim()
          ? obj.displayName.trim()
          : username;
      const role = typeof obj.role === 'string' ? (obj.role as AuthRole) : 'full_user';
      const lastLoginAt =
        typeof obj.lastLoginAt === 'string' ? obj.lastLoginAt : new Date(0).toISOString();
      if (!username || !VALID_ROLES.has(role)) continue;
      profiles.push({ username, displayName, role, lastLoginAt });
    }
    return profiles.sort((a, b) => (a.lastLoginAt < b.lastLoginAt ? 1 : -1));
  } catch {
    return [];
  }
}

export function saveKnownProfile(profile: Omit<KnownProfile, 'lastLoginAt'> & { lastLoginAt?: string }): KnownProfile[] {
  if (typeof window === 'undefined') return [];
  const normalizedUsername = profile.username.trim().toLowerCase();
  if (!normalizedUsername) return loadKnownProfiles();

  const nextEntry: KnownProfile = {
    username: normalizedUsername,
    displayName: profile.displayName.trim() || normalizedUsername,
    role: VALID_ROLES.has(profile.role) ? profile.role : 'full_user',
    lastLoginAt: profile.lastLoginAt ?? new Date().toISOString(),
  };

  const existing = loadKnownProfiles().filter((p) => p.username !== normalizedUsername);
  const nextList = [nextEntry, ...existing].slice(0, 8);
  try {
    window.localStorage.setItem(KNOWN_PROFILES_KEY, JSON.stringify(nextList));
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
  return nextList;
}

export function forgetKnownProfile(username: string): KnownProfile[] {
  if (typeof window === 'undefined') return [];
  const normalized = username.trim().toLowerCase();
  const nextList = loadKnownProfiles().filter((p) => p.username !== normalized);
  try {
    window.localStorage.setItem(KNOWN_PROFILES_KEY, JSON.stringify(nextList));
  } catch {
    // Ignore storage errors.
  }
  return nextList;
}
