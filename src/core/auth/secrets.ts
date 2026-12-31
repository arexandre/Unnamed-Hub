import type { AuthRole, SecretUserEntry } from './types';

const VALID_ROLES = new Set<AuthRole>(['admin', 'full_user', 'restricted_resident']);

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

export function parseAuthUsersSecret(raw: string | undefined | null): SecretUserEntry[] {
  if (!raw || typeof raw !== 'string') return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const users: SecretUserEntry[] = [];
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

    users.push({ id, username, displayName, pin, role, inHousehold });
  }
  return users;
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
