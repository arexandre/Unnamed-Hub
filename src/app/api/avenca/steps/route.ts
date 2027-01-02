import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';
import { parseDaysOfWeek, type AvencaShift } from '@/core/sprint4/avenca';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    productId?: unknown;
    shift?: unknown;
    daysOfWeek?: unknown;
    waitSeconds?: unknown;
    instruction?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const productId = typeof body.productId === 'string' ? body.productId.trim() : '';
  const shift: AvencaShift = body.shift === 'noite' ? 'noite' : 'manha';
  if (!productId) {
    return NextResponse.json({ ok: false, error: 'Selecione um produto.' }, { status: 400 });
  }

  const product = await auth.db
    .prepare('SELECT id FROM avenca_products WHERE id = ? AND user_id = ?')
    .bind(productId, auth.user.id)
    .first<{ id: string }>();

  if (!product) {
    return NextResponse.json({ ok: false, error: 'Produto não encontrado.' }, { status: 404 });
  }

  const maxOrderRow = await auth.db
    .prepare(
      `SELECT COALESCE(MAX(step_order), -1) AS max_order
         FROM avenca_routine_steps
        WHERE user_id = ? AND shift = ?`
    )
    .bind(auth.user.id, shift)
    .first<{ max_order: number }>();

  const nextOrder = Number(maxOrderRow?.max_order ?? -1) + 1;
  const daysOfWeek = parseDaysOfWeek(
    Array.isArray(body.daysOfWeek) ? (body.daysOfWeek as number[]) : undefined
  );
  const waitSeconds =
    typeof body.waitSeconds === 'number' && Number.isFinite(body.waitSeconds)
      ? Math.max(0, Math.min(1800, Math.round(body.waitSeconds)))
      : 0;
  const instruction =
    typeof body.instruction === 'string' ? body.instruction.trim().slice(0, 240) : '';

  const id = createId('avs');
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `INSERT INTO avenca_routine_steps
         (id, user_id, product_id, shift, step_order, days_of_week_json, wait_seconds,
          instruction, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      productId,
      shift,
      nextOrder,
      JSON.stringify(daysOfWeek),
      waitSeconds,
      instruction,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json({ ok: true, id, stepOrder: nextOrder }, { status: 201 });
}
