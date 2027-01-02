import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';

export const dynamic = 'force-dynamic';

interface LockoutRow {
  username: string;
  ip_hash: string;
  failed_attempts: number;
  window_started_at: string;
  locked_until: string | null;
  updated_at: string;
}

export async function GET(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const nowMs = Date.now();
  const res = await auth.db
    .prepare(
      `SELECT username, ip_hash, failed_attempts, window_started_at, locked_until, updated_at
         FROM auth_lockouts
        ORDER BY updated_at DESC
        LIMIT 100`
    )
    .all<LockoutRow>();

  const lockouts = (res.results ?? []).map((row) => {
    const lockedUntilMs = row.locked_until ? Date.parse(row.locked_until) : 0;
    const isLocked = Number.isFinite(lockedUntilMs) && lockedUntilMs > nowMs;
    return {
      username: row.username,
      ipHash: row.ip_hash,
      ipHashPrefix: row.ip_hash.slice(0, 10),
      failedAttempts: Number(row.failed_attempts ?? 0),
      windowStartedAt: row.window_started_at,
      lockedUntil: row.locked_until,
      isLocked,
      remainingSeconds: isLocked ? Math.ceil((lockedUntilMs - nowMs) / 1000) : 0,
      updatedAt: row.updated_at,
    };
  });

  return NextResponse.json({ ok: true, lockouts });
}

export async function DELETE(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  let body: { username?: unknown; ipHash?: unknown; clearAll?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  if (body.clearAll === true) {
    await auth.db.prepare('DELETE FROM auth_lockouts').run();
    return NextResponse.json({ ok: true, cleared: 'all' });
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const ipHash = typeof body.ipHash === 'string' ? body.ipHash.trim() : '';
  if (!username || !ipHash) {
    return NextResponse.json(
      { ok: false, error: 'Informe username e ipHash (ou clearAll: true).' },
      { status: 400 }
    );
  }

  await auth.db
    .prepare('DELETE FROM auth_lockouts WHERE username = ? AND ip_hash = ?')
    .bind(username, ipHash)
    .run();

  return NextResponse.json({ ok: true });
}
