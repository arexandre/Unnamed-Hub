import type { SessionClaims } from './types';

export const SESSION_COOKIE_NAME = 'hub_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 24 * 60 * 60; // 60 days for iOS PWA persistence

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signSessionToken(
  claims: Omit<SessionClaims, 'iat' | 'exp'>,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  maxAgeSeconds = SESSION_MAX_AGE_SECONDS
): Promise<string> {
  if (!secret || secret.length < 16) {
    throw new Error('AUTH_SESSION_SECRET ausente ou muito curto (mínimo 16 caracteres).');
  }
  const safeMaxAge = Math.max(3600, Math.floor(maxAgeSeconds));
  const fullClaims: SessionClaims = {
    ...claims,
    iat: nowSeconds,
    exp: nowSeconds + safeMaxAge,
  };
  const payloadBytes = new TextEncoder().encode(JSON.stringify(fullClaims));
  const payloadB64 = base64UrlEncode(payloadBytes);
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  const sigB64 = base64UrlEncode(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
  secret: string | undefined | null,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<SessionClaims | null> {
  if (!token || !secret || secret.length < 16) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  const sigBytes = base64UrlDecode(sigB64);
  if (!sigBytes) return null;

  const key = await importHmacKey(secret);
  const validSig = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes.buffer as ArrayBuffer,
    new TextEncoder().encode(payloadB64)
  );
  if (!validSig) return null;

  const payloadBytes = base64UrlDecode(payloadB64);
  if (!payloadBytes) return null;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as Partial<SessionClaims>;
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.username !== 'string' ||
      typeof parsed.role !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number'
    ) {
      return null;
    }
    if (parsed.exp <= nowSeconds) return null;
    return parsed as SessionClaims;
  } catch {
    return null;
  }
}

export function buildSessionCookieHeader(
  token: string,
  options: { secure: boolean; maxAge?: number }
): string {
  const maxAge = options.maxAge ?? SESSION_MAX_AGE_SECONDS;
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

export function isHttpsRequest(request: Request): boolean {
  const forwardedProto = request.headers.get('x-forwarded-proto');
  if (forwardedProto) {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseCookieHeader(header: string | null, name: string): string | null {
  if (!header) return null;
  const pairs = header.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return pair.slice(idx + 1).trim();
    }
  }
  return null;
}
