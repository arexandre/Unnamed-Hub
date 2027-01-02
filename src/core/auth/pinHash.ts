export const PBKDF2_ITERATIONS = 100000;
const SALT_BYTE_LENGTH = 16;
const DERIVED_KEY_BYTES = 32;
const MIN_ITERATIONS = 10000;
const MAX_ITERATIONS = 500000;

export type PinRoleInput = 'admin' | 'user' | 'full_user' | 'restricted_resident';

export function validatePinForRole(
  pin: string,
  role: PinRoleInput,
  customMinLength?: number
): { valid: boolean; minLength: number; reason?: string } {
  const baseMin = role === 'admin' ? 8 : 6;
  const minLength = customMinLength ? Math.max(baseMin, Math.round(customMinLength)) : baseMin;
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
          ? `PIN de Admin deve ter no mínimo ${minLength} dígitos.`
          : `PIN de usuário deve ter no mínimo ${minLength} dígitos.`,
    };
  }
  return { valid: true, minLength };
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function derivePbkdf2Sha256(
  pin: string,
  salt: Uint8Array,
  iterations: number,
  keyLengthBytes: number
): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const saltBuffer = new Uint8Array(salt);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    keyLengthBytes * 8
  );

  return new Uint8Array(derivedBits);
}

export async function hashPin(pin: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const normalizedPin = pin.trim();
  if (!/^\d+$/.test(normalizedPin)) {
    throw new Error('O PIN deve conter apenas dígitos numéricos.');
  }
  const safeIterations = Math.max(MIN_ITERATIONS, Math.min(MAX_ITERATIONS, Math.round(iterations)));
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTE_LENGTH));
  const derived = await derivePbkdf2Sha256(normalizedPin, salt, safeIterations, DERIVED_KEY_BYTES);
  return `pbkdf2_sha256$${safeIterations}$${bytesToHex(salt)}$${bytesToHex(derived)}`;
}

export async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  const normalizedPin = pin.trim();
  if (!normalizedPin || !/^\d+$/.test(normalizedPin) || typeof storedHash !== 'string') {
    return false;
  }

  const parts = storedHash.trim().split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    return false;
  }

  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) {
    return false;
  }

  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (!salt || !expected || salt.length < 8 || expected.length < 16) {
    return false;
  }

  try {
    const derived = await derivePbkdf2Sha256(normalizedPin, salt, iterations, expected.length);
    return timingSafeEqualBytes(derived, expected);
  } catch {
    return false;
  }
}
