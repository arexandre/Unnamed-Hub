import { NextResponse } from 'next/server';
import { readAuthSecrets } from '@/core/auth/env';
import {
  checkAuthLockout,
  clearAuthLockout,
  extractClientIp,
  hashIpAddress,
  recordFailedLogin,
} from '@/core/auth/lockout';
import { findAndVerifySecretUser, parseAuthUsersSecret } from '@/core/auth/secrets';
import { mapDbUser } from '@/core/auth/serverAuth';
import {
  buildSessionCookieHeader,
  isHttpsRequest,
  signSessionToken,
} from '@/core/auth/session';
import type { AuthRole } from '@/core/auth/types';
import { getD1Database } from '@/core/db/d1';
import { ensureUserSeeded } from '@/core/db/seedUser';

export const dynamic = 'force-dynamic';

interface DbUserRow {
  id: string;
  username: string;
  display_name: string;
  role: AuthRole;
  in_household: number;
  ai_enabled: number;
  ai_daily_limit: number;
}

function formatRemaining(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0) return `${mins} min e ${secs} s`;
  return `${secs} s`;
}

export async function POST(request: Request) {
  let body: { username?: unknown; pin?: unknown };
  try {
    body = (await request.json()) as { username?: unknown; pin?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: 'Requisição inválida.' }, { status: 400 });
  }

  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

  if (!username || !pin) {
    return NextResponse.json(
      { ok: false, error: 'Informe usuário e PIN.' },
      { status: 400 }
    );
  }

  const { usersSecret, sessionSecret } = await readAuthSecrets();
  if (!usersSecret || !sessionSecret) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Autenticação não configurada no servidor (secrets ausentes).',
      },
      { status: 503 }
    );
  }

  let db;
  try {
    db = await getD1Database();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Banco D1 indisponível neste ambiente.' },
      { status: 503 }
    );
  }

  const ipHash = await hashIpAddress(extractClientIp(request));
  const lockout = await checkAuthLockout(db, username, ipHash);
  if (lockout.locked) {
    return NextResponse.json(
      {
        ok: false,
        error: `Muitas tentativas inválidas. Tente novamente em ${formatRemaining(lockout.remainingSeconds)}.`,
        remainingSeconds: lockout.remainingSeconds,
      },
      { status: 429 }
    );
  }

  const secretUsers = parseAuthUsersSecret(usersSecret);
  const verified = findAndVerifySecretUser(secretUsers, username, pin);

  if (!verified) {
    const failed = await recordFailedLogin(db, username, ipHash);
    if (failed.locked) {
      return NextResponse.json(
        {
          ok: false,
          error: `Acesso bloqueado por 15 minutos após 5 tentativas inválidas.`,
          remainingSeconds: failed.remainingSeconds,
        },
        { status: 429 }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: 'Usuário ou PIN inválido.',
        attemptsRemaining: Math.max(0, 5 - failed.attempts),
      },
      { status: 401 }
    );
  }

  await clearAuthLockout(db, username, ipHash);

  const nowIso = new Date().toISOString();
  const defaultAiEnabled = verified.role === 'admin' ? 1 : 0;
  const defaultAiLimit = verified.role === 'admin' ? 50 : 0;

  // Insert on first login; preserve Admin-edited role, in_household, ai_enabled and ai_daily_limit.
  await db
    .prepare(
      `INSERT INTO users (id, username, display_name, role, in_household, ai_enabled, ai_daily_limit, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         username = excluded.username,
         display_name = excluded.display_name,
         updated_at = excluded.updated_at`
    )
    .bind(
      verified.id,
      verified.username,
      verified.displayName,
      verified.role,
      verified.inHousehold ? 1 : 0,
      defaultAiEnabled,
      defaultAiLimit,
      nowIso,
      nowIso
    )
    .run();

  const row = await db
    .prepare(
      `SELECT id, username, display_name, role, in_household, ai_enabled, ai_daily_limit
         FROM users
        WHERE id = ?`
    )
    .bind(verified.id)
    .first<DbUserRow>();

  if (!row) {
    return NextResponse.json({ ok: false, error: 'Erro ao sincronizar usuário.' }, { status: 500 });
  }

  await ensureUserSeeded(db, row.id);

  const authUser = mapDbUser(row);
  const token = await signSessionToken(
    { sub: authUser.id, username: authUser.username, role: authUser.role },
    sessionSecret
  );

  const response = NextResponse.json({
    ok: true,
    user: authUser,
    redirectTo: authUser.role === 'restricted_resident' ? '/inara/morador' : '/',
  });
  response.headers.set(
    'Set-Cookie',
    buildSessionCookieHeader(token, { secure: isHttpsRequest(request) })
  );
  return response;
}
