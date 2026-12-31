import type { AuthRole, SecretUserEntry } from './types';

const VALID_ROLES = new Set<AuthRole>(['admin', 'full_user', 'restricted_resident']);

export type AuthUsersParseErrorCode =
  | 'MISSING_AUTH_USERS_SECRET'
  | 'INVALID_AUTH_USERS_JSON'
  | 'INVALID_PIN_RULES'
  | 'DUPLICATE_PIN_CONFIG';

export type ParseAuthUsersResult =
  | { ok: true; users: SecretUserEntry[] }
  | { ok: false; code: AuthUsersParseErrorCode };

export function validatePinRule(pin: string, role: AuthRole): {
  valid: boolean;
  minLength: number;
  reason?: string;
} {
  const minLength = role === 'admin' ? 8 : 6;
  if (!/^\d+$/.test(pin)) {
    return {
      valid: false,
      minLength,
      reason: 'O PIN deve conter apenas dígitos numéricos.',
    };
  }
  if (pin.length < minLength) {
    return {
      valid: false,
      minLength,
      reason:
        role === 'admin'
          ? 'PIN de Admin deve ter no mínimo 8 dígitos.'
          : 'PIN de usuário deve ter no mínimo 6 dígitos.',
    };
  }
  return { valid: true, minLength };
}

export function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

function unwrapOuterQuotes(value: string): string {
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === "'" && last === "'") || (first === '"' && last === '"')) {
      return value.slice(1, -1).trim();
    }
  }
  return value;
}

function tryParseJsonArray(rawText: string): unknown[] | null {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return null;

  const candidates = [cleaned, unwrapOuterQuotes(cleaned)];

  for (const candidate of candidates) {
    try {
      const firstPass: unknown = JSON.parse(candidate);
      if (Array.isArray(firstPass)) return firstPass;
      // Handle accidental double-encoded JSON string pasted in Cloudflare Dashboard.
      if (typeof firstPass === 'string') {
        const secondPass: unknown = JSON.parse(firstPass.trim());
        if (Array.isArray(secondPass)) return secondPass;
      }
    } catch {
      // Try next tolerant candidate.
    }
  }

  return null;
}

export function parseAuthUsersSecretDetailed(
  raw: string | unknown[] | undefined | null
): ParseAuthUsersResult {
  if (raw === undefined || raw === null) {
    return { ok: false, code: 'MISSING_AUTH_USERS_SECRET' };
  }

  let parsed: unknown[] | null = null;
  if (Array.isArray(raw)) {
    parsed = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.replace(/^\uFEFF/, '').trim();
    if (!trimmed) {
      return { ok: false, code: 'MISSING_AUTH_USERS_SECRET' };
    }
    parsed = tryParseJsonArray(trimmed);
  }

  if (!parsed || parsed.length === 0) {
    return { ok: false, code: 'INVALID_AUTH_USERS_JSON' };
  }

  const users: SecretUserEntry[] = [];
  const seenPins = new Set<string>();
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const username = typeof obj.username === 'string' ? obj.username.trim().toLowerCase() : '';
    const displayName =
      typeof obj.displayName === 'string' && obj.displayName.trim()
        ? obj.displayName.trim()
        : username;
    const pin = typeof obj.pin === 'string' ? obj.pin.trim() : '';
    const role = typeof obj.role === 'string' ? (obj.role.trim() as AuthRole) : 'full_user';
    const inHousehold = obj.inHousehold === true || obj.inHousehold === 1;

    if (!id || !username || !VALID_ROLES.has(role)) continue;
    if (!validatePinRule(pin, role).valid) continue;

    if (seenPins.has(pin)) {
      return { ok: false, code: 'DUPLICATE_PIN_CONFIG' };
    }
    seenPins.add(pin);

    users.push({ id, username, displayName, pin, role, inHousehold });
  }

  if (users.length === 0) {
    return { ok: false, code: 'INVALID_PIN_RULES' };
  }

  return { ok: true, users };
}

export function parseAuthUsersSecret(
  raw: string | unknown[] | undefined | null
): SecretUserEntry[] {
  const result = parseAuthUsersSecretDetailed(raw);
  return result.ok ? result.users : [];
}

/**
 * Matches a numeric PIN across all configured users in constant time
 * (evaluates every entry without returning early on first match).
 */
export function findAndVerifyUserByPin(
  users: SecretUserEntry[],
  pinInput: string
): SecretUserEntry | null {
  const normalizedPin = pinInput.trim();
  if (!normalizedPin || !/^\d+$/.test(normalizedPin)) {
    timingSafeEqual(normalizedPin || '0', '00000000');
    return null;
  }

  let matched: SecretUserEntry | null = null;
  for (const entry of users) {
    if (timingSafeEqual(normalizedPin, entry.pin)) {
      matched = entry;
    }
  }
  return matched;
}

export function findAndVerifySecretUser(
  users: SecretUserEntry[],
  usernameInput: string,
  pinInput: string
): SecretUserEntry | null {
  const normalizedUsername = usernameInput.trim().toLowerCase();
  const normalizedPin = pinInput.trim();
  if (!normalizedUsername || !normalizedPin) return null;

  const entry = users.find((u) => u.username === normalizedUsername);
  if (!entry) {
    // Perform dummy compare to avoid timing hints on missing username.
    timingSafeEqual(normalizedPin, '00000000');
    return null;
  }

  return timingSafeEqual(normalizedPin, entry.pin) ? entry : null;
}
