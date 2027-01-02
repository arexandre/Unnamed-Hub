import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import { listRoutines } from '@/core/inara/inaraRepo';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const key = typeof body?.routineKey === 'string' ? body.routineKey.trim() : '';
  if (!key) {
    return NextResponse.json({ ok: false, error: 'routineKey obrigatório.' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  if (typeof body?.isActive === 'boolean') {
    await auth.db
      .prepare(`UPDATE inara_routines SET is_active = ?, updated_at = ? WHERE routine_key = ?`)
      .bind(body.isActive ? 1 : 0, nowIso, key)
      .run();
  }

  const routines = await listRoutines(auth.db);
  return NextResponse.json({ ok: true, routines });
}
