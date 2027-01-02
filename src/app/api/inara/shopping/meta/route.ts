import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const itemId = typeof body?.itemId === 'string' ? body.itemId.trim() : '';
  if (!itemId) {
    return NextResponse.json({ ok: false, error: 'itemId obrigatório.' }, { status: 400 });
  }

  const urgency = ['Alta', 'Normal', 'Baixa'].includes(String(body?.urgency ?? ''))
    ? String(body?.urgency)
    : 'Normal';
  const estimatedPriceCents = Math.max(
    0,
    Math.round(Number(body?.estimatedPriceCents ?? 0))
  );
  const notes = typeof body?.notes === 'string' ? body.notes.slice(0, 300) : '';
  const deadlineDate =
    typeof body?.deadlineDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.deadlineDate)
      ? body.deadlineDate
      : null;

  await auth.db
    .prepare(
      `INSERT INTO inara_shopping_meta (item_id, urgency, estimated_price_cents, notes, deadline_date, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(item_id) DO UPDATE SET
         urgency = excluded.urgency,
         estimated_price_cents = excluded.estimated_price_cents,
         notes = excluded.notes,
         deadline_date = excluded.deadline_date,
         updated_at = excluded.updated_at`
    )
    .bind(itemId, urgency, estimatedPriceCents, notes, deadlineDate, new Date().toISOString())
    .run();

  return NextResponse.json({ ok: true });
}
