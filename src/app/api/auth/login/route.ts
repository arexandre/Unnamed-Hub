import { NextResponse } from 'next/server';
import { resolveHybridLoginMode, type D1AuthRole } from '@/core/auth/d1AuthRules';
import { countActiveD1Users, syncAuthUserToLegacyUsers } from '@/core/auth/d1Users';
import { readAuthSecrets } from '@/core/auth/env';
import {
  checkAuthLockout,
  clearAuthLockout,
  extractClientIp,
  hashIpAddress,
  recordFailedLogin,
} from '@/core/auth/lockout';
import { verifyPin } from '@/core/auth/pinHash';
import {
  findAndVerifySecretUser,
  parseAuthUsersSecretDetailed,
} from '@/core/auth/secrets';
import { mapDbUser } from '@/core/auth/serverAuth';
import {
  buildSessionCookieHeader,
  isHttpsRequest,
  signSessionToken,
} from '@/core/auth/session';
import type { AuthRole } from '@/core/auth/types';
import { getD1Database } from '@/core/db/d1';
import { loadSystemPolicies } from '@/core/db/policiesService';
import { ensureUserSeeded } from '@/core/db/seedUser';

export const dynamic = 'force-dynamic';

interface D1AuthUserRow {
  id: string;
  username: string;
  display_name: string;
  role: D1AuthRole;
  in_household: number;
  pin_hash: string;
  is_active: number;
}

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

  if (!username) {
    return NextResponse.json({ ok: false, error: 'Informe o usuário.' }, { status: 400 });
  }

  if (!pin || !/^\d+$/.test(pin)) {
    return NextResponse.json(
      { ok: false, error: 'Informe um PIN numérico.' },
      { status: 400 }
    );
  }

  let db;
  try {
    db = await getD1Database();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        code: 'MISSING_DB_BINDING',
        error: 'Banco D1 indisponível neste ambiente.',
      },
      { status: 503 }
    );
  }

  const { usersSecretRaw, sessionSecret } = await readAuthSecrets();

  if (!sessionSecret) {
    return NextResponse.json(
      {
        ok: false,
        code: 'MISSING_AUTH_SESSION_SECRET',
        error: 'Segredo AUTH_SESSION_SECRET não configurado no servidor.',
      },
      { status: 503 }
    );
  }

  if (sessionSecret.length < 16) {
    return NextResponse.json(
      {
        ok: false,
        code: 'INVALID_AUTH_SESSION_SECRET',
        error: 'AUTH_SESSION_SECRET precisa ter no mínimo 16 caracteres.',
      },
      { status: 503 }
    );
  }

  const [activeD1UserCount, d1User] = await Promise.all([
    countActiveD1Users(db),
    db
      .prepare(
        `SELECT id, username, display_name, role, in_household, pin_hash, is_active
           FROM auth_users
          WHERE username = ?`
      )
      .bind(username)
      .first<D1AuthUserRow>(),
  ]);

  const parsedEnv = usersSecretRaw ? parseAuthUsersSecretDetailed(usersSecretRaw) : null;

  const loginMode = resolveHybridLoginMode({
    activeD1UserCount,
    hasD1RecordForUsername: Boolean(d1User),
    d1RecordActive: d1User?.is_active === 1,
    envSecretPresent: Boolean(usersSecretRaw),
    envSecretParseOk: Boolean(parsedEnv?.ok),
    envSecretErrorCode: parsedEnv && !parsedEnv.ok ? parsedEnv.code : undefined,
  });

  if (loginMode.action === 'error_503') {
    const errorMessage =
      loginMode.code === 'INVALID_AUTH_USERS_JSON'
        ? 'Formato JSON inválido em AUTH_USERS_SECRET.'
        : loginMode.code === 'INVALID_PIN_RULES'
        ? 'Nenhum usuário válido em AUTH_USERS_SECRET (verifique a regra de dígitos do PIN).'
        : 'Segredo AUTH_USERS_SECRET não configurado no servidor e nenhum usuário ativo no banco.';
    return NextResponse.json(
      {
        ok: false,
        code: loginMode.code,
        error: errorMessage,
      },
      { status: 503 }
    );
  }

  const policies = await loadSystemPolicies(db);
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

  let verified: {
    id: string;
    username: string;
    displayName: string;
    role: D1AuthRole | AuthRole;
    inHousehold: boolean;
    authSource: 'd1' | 'env';
  } | null = null;

  if (loginMode.action === 'verify_d1' && d1User) {
    const okPin = await verifyPin(pin, d1User.pin_hash);
    if (okPin) {
      verified = {
        id: d1User.id,
        username: d1User.username,
        displayName: d1User.display_name,
        role: d1User.role,
        inHousehold: d1User.in_household === 1,
        authSource: 'd1',
      };
    }
  } else if (loginMode.action === 'verify_env' && parsedEnv?.ok) {
    const envMatch = findAndVerifySecretUser(parsedEnv.users, username, pin);
    if (envMatch) {
      verified = {
        id: envMatch.id,
        username: envMatch.username,
        displayName: envMatch.displayName,
        role: envMatch.role,
        inHousehold: envMatch.inHousehold,
        authSource: 'env',
      };
    }
  }

  if (!verified) {
    const failed = await recordFailedLogin(db, username, ipHash, Date.now(), {
      maxAttempts: policies.lockoutMaxAttempts,
      durationMinutes: policies.lockoutDurationMinutes,
    });
    if (failed.locked) {
      return NextResponse.json(
        {
          ok: false,
          error: `Acesso bloqueado por ${policies.lockoutDurationMinutes} minuto(s) após ${policies.lockoutMaxAttempts} tentativas inválidas.`,
          remainingSeconds: failed.remainingSeconds,
        },
        { status: 429 }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error:
          loginMode.action === 'deny_inactive_d1'
            ? 'Conta desativada pelo administrador.'
            : 'Usuário ou PIN inválido.',
        attemptsRemaining: Math.max(0, policies.lockoutMaxAttempts - failed.attempts),
      },
      { status: 401 }
    );
  }

  await clearAuthLockout(db, username, ipHash);

  const nowIso = new Date().toISOString();
  await syncAuthUserToLegacyUsers(db, {
    id: verified.id,
    username: verified.username,
    displayName: verified.displayName,
    role: verified.role === 'full_user' ? 'user' : verified.role,
    inHousehold: verified.inHousehold,
    nowIso,
    forceSyncRoleAndHousehold: verified.authSource === 'd1',
  });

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
  authUser.authSource = verified.authSource;

  const sessionMaxAge = policies.sessionDurationDays * 24 * 60 * 60;
  const token = await signSessionToken(
    { sub: authUser.id, username: authUser.username, role: authUser.role },
    sessionSecret,
    Math.floor(Date.now() / 1000),
    sessionMaxAge
  );

  const response = NextResponse.json({
    ok: true,
    user: {
      id: authUser.id,
      username: authUser.username,
      displayName: authUser.displayName,
      role: authUser.role,
      inHousehold: authUser.inHousehold,
      aiEnabled: authUser.aiEnabled,
      aiDailyLimit: authUser.aiDailyLimit,
      authSource: authUser.authSource,
    },
    redirectTo:
      authUser.role === 'admin'
        ? '/ajustes/admin'
        : authUser.role === 'restricted_resident'
        ? '/inara/morador'
        : '/',
  });
  response.headers.set(
    'Set-Cookie',
    buildSessionCookieHeader(token, { secure: isHttpsRequest(request), maxAge: sessionMaxAge })
  );
  return response;
}
