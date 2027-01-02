import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { isValidHhmm } from '@/core/timeWindows';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare(
      `SELECT id, name, start_hhmm, end_hhmm, module_ids_json, sort_order, is_active
         FROM time_windows
        WHERE id = ? AND user_id = ?`
    )
    .bind(id, auth.user.id)
    .first<{
      id: string;
      name: string;
      start_hhmm: string;
      end_hhmm: string;
      module_ids_json: string;
      sort_order: number;
      is_active: number;
    }>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Janela não encontrada.' }, { status: 404 });
  }

  const name =
    typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name;
  const startHhmm =
    typeof body.startHhmm === 'string' ? body.startHhmm.trim() : existing.start_hhmm;
  const endHhmm =
    typeof body.endHhmm === 'string' ? body.endHhmm.trim() : existing.end_hhmm;

  if (!isValidHhmm(startHhmm) || !isValidHhmm(endHhmm)) {
    return NextResponse.json(
      { ok: false, error: 'Horários devem estar no formato HH:MM.' },
      { status: 400 }
    );
  }

  const moduleIdsJson = Array.isArray(body.moduleIds)
    ? JSON.stringify(body.moduleIds.filter((v): v is string => typeof v === 'string'))
    : existing.module_ids_json;
  const sortOrder =
    typeof body.sortOrder === 'number' && Number.isFinite(body.sortOrder)
      ? Math.round(body.sortOrder)
      : existing.sort_order;
  const isActive =
    typeof body.isActive === 'boolean' ? (body.isActive ? 1 : 0) : existing.is_active;
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `UPDATE time_windows
          SET name = ?, start_hhmm = ?, end_hhmm = ?, module_ids_json = ?,
              sort_order = ?, is_active = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(name, startHhmm, endHhmm, moduleIdsJson, sortOrder, isActive, nowIso, id, auth.user.id)
    .run();

  return NextResponse.json({
    ok: true,
    timeWindow: {
      id,
      userId: auth.user.id,
      name,
      startHhmm,
      endHhmm,
      moduleIds: JSON.parse(moduleIdsJson),
      sortOrder,
      isActive: isActive === 1,
    },
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const res = await auth.db
    .prepare('DELETE FROM time_windows WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return NextResponse.json({ ok: false, error: 'Janela não encontrada.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}
