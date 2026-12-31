import { NextResponse } from 'next/server';
import { mapDbUser, requireAuth } from '@/core/auth/serverAuth';
import type { AuthRole } from '@/core/auth/types';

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

export async function GET(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const res = await auth.db
    .prepare(
      `SELECT id, username, display_name, role, in_household, ai_enabled, ai_daily_limit
         FROM users
        ORDER BY username ASC`
    )
    .all<DbUserRow>();

  return NextResponse.json({
    ok: true,
    users: (res.results ?? []).map(mapDbUser),
  });
}
