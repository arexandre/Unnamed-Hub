import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { parseDaysOfWeek, type AvencaShift } from '@/core/sprint4/avenca';

export const dynamic = 'force-dynamic';

interface StepRow {
  id: string;
  user_id: string;
  shift: AvencaShift;
  step_order: number;
  days_of_week_json: string;
  wait_seconds: number;
  instruction: string;
  is_active: number;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: {
    direction?: unknown;
    shift?: unknown;
    daysOfWeek?: unknown;
    waitSeconds?: unknown;
    instruction?: unknown;
    isActive?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare('SELECT * FROM avenca_routine_steps WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .first<StepRow>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Etapa não encontrada.' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();

  if (body.direction === 'up' || body.direction === 'down') {
    const siblingsRes = await auth.db
      .prepare(
        `SELECT s.id, s.step_order
           FROM avenca_routine_steps s
           INNER JOIN avenca_products p ON p.id = s.product_id AND p.user_id = s.user_id
          WHERE s.user_id = ? AND s.shift = ? AND p.status != 'archived'
          ORDER BY s.step_order ASC, s.created_at ASC`
      )
      .bind(auth.user.id, existing.shift)
      .all<{ id: string; step_order: number }>();

    const siblings = siblingsRes.results ?? [];
    const idx = siblings.findIndex((s) => s.id === id);
    const swapIdx = body.direction === 'up' ? idx - 1 : idx + 1;
    if (idx !== -1 && swapIdx >= 0 && swapIdx < siblings.length) {
      const reordered = [...siblings];
      const temp = reordered[idx];
      reordered[idx] = reordered[swapIdx];
      reordered[swapIdx] = temp;

      await auth.db.batch(
        reordered.map((item, newOrder) =>
          auth.db
            .prepare(
              'UPDATE avenca_routine_steps SET step_order = ?, updated_at = ? WHERE id = ? AND user_id = ?'
            )
            .bind(newOrder, nowIso, item.id, auth.user.id)
        )
      );
    }
    return NextResponse.json({ ok: true });
  }

  const nextShift: AvencaShift =
    body.shift === 'manha' || body.shift === 'noite' ? body.shift : existing.shift;
  const nextDays = Array.isArray(body.daysOfWeek)
    ? JSON.stringify(parseDaysOfWeek(body.daysOfWeek as number[]))
    : existing.days_of_week_json;
  const nextWait =
    typeof body.waitSeconds === 'number' && Number.isFinite(body.waitSeconds)
      ? Math.max(0, Math.min(1800, Math.round(body.waitSeconds)))
      : existing.wait_seconds;
  const nextInstruction =
    typeof body.instruction === 'string'
      ? body.instruction.trim().slice(0, 240)
      : existing.instruction;
  const nextActive =
    typeof body.isActive === 'boolean' ? (body.isActive ? 1 : 0) : existing.is_active;

  await auth.db
    .prepare(
      `UPDATE avenca_routine_steps
          SET shift = ?, days_of_week_json = ?, wait_seconds = ?,
              instruction = ?, is_active = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(nextShift, nextDays, nextWait, nextInstruction, nextActive, nowIso, id, auth.user.id)
    .run();

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  await auth.db
    .prepare('DELETE FROM avenca_routine_steps WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();

  return NextResponse.json({ ok: true });
}
