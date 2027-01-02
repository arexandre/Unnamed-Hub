import type { D1Database } from '../db/d1';

export const LOCKOUT_MAX_ATTEMPTS = 5;
export const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export async function hashIpAddress(ip: string): Promise<string> {
  const data = new TextEncoder().encode(ip.trim() || 'unknown');
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex.slice(0, 32);
}

export function extractClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'local';
}

interface LockoutRow {
  username: string;
  ip_hash: string;
  failed_attempts: number;
  window_started_at: string;
  locked_until: string | null;
}

export async function checkAuthLockout(
  db: D1Database,
  username: string,
  ipHash: string,
  nowMs = Date.now()
): Promise<{ locked: boolean; remainingSeconds: number }> {
  const row = await db
    .prepare(
      `SELECT username, ip_hash, failed_attempts, window_started_at, locked_until
         FROM auth_lockouts
        WHERE username = ? AND ip_hash = ?`
    )
    .bind(username, ipHash)
    .first<LockoutRow>();

  if (!row || !row.locked_until) {
    return { locked: false, remainingSeconds: 0 };
  }

  const lockedUntilMs = Date.parse(row.locked_until);
  if (!Number.isFinite(lockedUntilMs) || lockedUntilMs <= nowMs) {
    return { locked: false, remainingSeconds: 0 };
  }

  return {
    locked: true,
    remainingSeconds: Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000)),
  };
}

export async function recordFailedLogin(
  db: D1Database,
  username: string,
  ipHash: string,
  nowMs = Date.now(),
  policy?: { maxAttempts?: number; durationMinutes?: number }
): Promise<{ locked: boolean; remainingSeconds: number; attempts: number }> {
  const maxAttempts = Math.max(3, Math.min(20, Math.round(policy?.maxAttempts ?? LOCKOUT_MAX_ATTEMPTS)));
  const durationMs =
    Math.max(1, Math.min(240, Math.round(policy?.durationMinutes ?? LOCKOUT_DURATION_MS / 60000))) *
    60 *
    1000;
  const windowMs = Math.max(LOCKOUT_WINDOW_MS, durationMs);

  const nowIso = new Date(nowMs).toISOString();
  const row = await db
    .prepare(
      `SELECT failed_attempts, window_started_at, locked_until
         FROM auth_lockouts
        WHERE username = ? AND ip_hash = ?`
    )
    .bind(username, ipHash)
    .first<LockoutRow>();

  const windowStartMs = row ? Date.parse(row.window_started_at) : 0;
  const expiredWindow = !row || !Number.isFinite(windowStartMs) || nowMs - windowStartMs > windowMs;

  const attempts = expiredWindow ? 1 : (row?.failed_attempts ?? 0) + 1;
  const newWindowStart = expiredWindow ? nowIso : row!.window_started_at;
  const shouldLock = attempts >= maxAttempts;
  const lockedUntil = shouldLock ? new Date(nowMs + durationMs).toISOString() : null;

  await db
    .prepare(
      `INSERT INTO auth_lockouts (username, ip_hash, failed_attempts, window_started_at, locked_until, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(username, ip_hash) DO UPDATE SET
         failed_attempts = excluded.failed_attempts,
         window_started_at = excluded.window_started_at,
         locked_until = excluded.locked_until,
         updated_at = excluded.updated_at`
    )
    .bind(username, ipHash, attempts, newWindowStart, lockedUntil, nowIso)
    .run();

  return {
    locked: shouldLock,
    remainingSeconds: shouldLock ? Math.ceil(durationMs / 1000) : 0,
    attempts,
  };
}

export async function clearAuthLockout(
  db: D1Database,
  username: string,
  ipHash: string
): Promise<void> {
  await db
    .prepare('DELETE FROM auth_lockouts WHERE username = ? AND ip_hash = ?')
    .bind(username, ipHash)
    .run();
}

// Fixed scope key keeps IP-only lockout compatible with PK (username, ip_hash) without a new migration.
const PIN_LOCKOUT_KEY = '__pin__';

export async function checkIpLockout(
  db: D1Database,
  ipHash: string,
  nowMs = Date.now()
): Promise<{ locked: boolean; remainingSeconds: number }> {
  return checkAuthLockout(db, PIN_LOCKOUT_KEY, ipHash, nowMs);
}

export async function recordFailedIpLogin(
  db: D1Database,
  ipHash: string,
  nowMs = Date.now()
): Promise<{ locked: boolean; remainingSeconds: number; attempts: number }> {
  return recordFailedLogin(db, PIN_LOCKOUT_KEY, ipHash, nowMs);
}

export async function clearIpLockout(db: D1Database, ipHash: string): Promise<void> {
  return clearAuthLockout(db, PIN_LOCKOUT_KEY, ipHash);
}
