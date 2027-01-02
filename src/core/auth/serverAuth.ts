import { NextResponse } from 'next/server';
import { getD1Database, type D1Database } from '../db/d1';
import { readAuthSecrets } from './env';
import {
  ADMIN_ACCOUNT_RESTRICTED_CODE,
  ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
  requirePersonalUser,
} from './permissions';
import {
  isModuleAllowedForUser,
  MODULE_DISABLED_BY_ADMIN_CODE,
  MODULE_DISABLED_BY_ADMIN_MESSAGE,
  type PermissionModuleKey,
} from './policies';
import { loadUserAllowedModules } from '../db/policiesService';
import { parseCookieHeader, SESSION_COOKIE_NAME, verifySessionToken } from './session';
import type { AuthRole, AuthUser } from './types';

interface DbUserRow {
  id: string;
  username: string;
  display_name: string;
  role: AuthRole;
  in_household: number;
  ai_enabled: number;
  ai_daily_limit: number;
}

export function mapDbUser(row: DbUserRow): AuthUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    inHousehold: row.in_household === 1,
    aiEnabled: Number(row.ai_enabled) === 1,
    aiDailyLimit: Number(row.ai_daily_limit ?? 0),
  };
}

export async function getAuthenticatedSession(request: Request): Promise<{
  user: AuthUser;
  db: D1Database;
} | null> {
  const { sessionSecret } = await readAuthSecrets();
  const token = parseCookieHeader(request.headers.get('cookie'), SESSION_COOKIE_NAME);
  const claims = await verifySessionToken(token, sessionSecret);
  if (!claims) return null;

  let db: D1Database;
  try {
    db = await getD1Database();
  } catch {
    return null;
  }

  const [row, d1Status] = await Promise.all([
    db
      .prepare(
        `SELECT id, username, display_name, role, in_household, ai_enabled, ai_daily_limit
           FROM users
          WHERE id = ?`
      )
      .bind(claims.sub)
      .first<DbUserRow>(),
    db
      .prepare('SELECT is_active FROM auth_users WHERE id = ?')
      .bind(claims.sub)
      .first<{ is_active: number }>()
      .catch(() => null),
  ]);

  if (!row) return null;
  if (d1Status && d1Status.is_active !== 1) return null;

  const user = mapDbUser(row);
  user.authSource = d1Status ? 'd1' : 'env';
  return { user, db };
}

export type RequireAuthResult =
  | { ok: true; user: AuthUser; db: D1Database }
  | { ok: false; response: NextResponse };

export async function requireAuth(
  request: Request,
  options: { adminOnly?: boolean; allowRestricted?: boolean; blockAdmin?: boolean } = {}
): Promise<RequireAuthResult> {
  const session = await getAuthenticatedSession(request);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Sessão inválida ou expirada.' },
        { status: 401 }
      ),
    };
  }

  if (options.adminOnly && session.user.role !== 'admin') {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Acesso restrito ao administrador.' },
        { status: 403 }
      ),
    };
  }

  if (options.blockAdmin && session.user.role === 'admin') {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
          code: ADMIN_ACCOUNT_RESTRICTED_CODE,
        },
        { status: 403 }
      ),
    };
  }

  if (!options.allowRestricted && session.user.role === 'restricted_resident') {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Acesso limitado às tarefas da casa.' },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user: session.user, db: session.db };
}

export async function requirePersonalAuth(
  request: Request,
  options?: { moduleKey?: PermissionModuleKey }
): Promise<RequireAuthResult> {
  const session = await getAuthenticatedSession(request);
  const check = requirePersonalUser(session);
  if (!check.ok || !session) {
    const status = check.ok ? 401 : check.status;
    const error = check.ok ? 'Sessão inválida ou expirada.' : check.error;
    const code = check.ok ? 'UNAUTHENTICATED' : check.code;
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error, code }, { status }),
    };
  }

  if (options?.moduleKey) {
    const allowedModules = await loadUserAllowedModules(session.db, session.user.id);
    if (!isModuleAllowedForUser(allowedModules, options.moduleKey)) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            ok: false,
            error: MODULE_DISABLED_BY_ADMIN_MESSAGE,
            code: MODULE_DISABLED_BY_ADMIN_CODE,
          },
          { status: 403 }
        ),
      };
    }
  }

  return { ok: true, user: session.user, db: session.db };
}
