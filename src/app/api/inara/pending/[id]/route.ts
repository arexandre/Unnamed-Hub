import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import { createHouseExpense } from '@/core/inara/inaraRepo';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as { decision?: string } | null;
  const decision = body?.decision === 'approved' ? 'approved' : body?.decision === 'rejected' ? 'rejected' : null;
  if (!decision) {
    return NextResponse.json({ ok: false, error: 'Decisão inválida.' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const updateRes = await auth.db
    .prepare(
      `UPDATE inara_pending_actions
          SET status = ?, resolved_at = ?
        WHERE id = ?
          AND status = 'pending'
          AND user_id = ?
          AND expires_at > ?`
    )
    .bind(decision, nowIso, id, auth.user.id, nowIso)
    .run();

  if (Number(updateRes.meta?.changes ?? 0) === 0) {
    return NextResponse.json(
      { ok: false, error: 'Ação já resolvida, expirada ou não pertence a você.' },
      { status: 409 }
    );
  }

  const row = await auth.db
    .prepare(`SELECT intent, summary_text, payload_json FROM inara_pending_actions WHERE id = ?`)
    .bind(id)
    .first<{ intent: string; summary_text: string; payload_json: string }>();

  if (!row) {
    return NextResponse.json({ ok: false, error: 'Ação não encontrada.' }, { status: 404 });
  }

  let message = `❌ Ação cancelada: ${row.summary_text}`;
  if (decision === 'approved') {
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(row.payload_json) as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (row.intent === 'expense_create') {
      await createHouseExpense(auth.db, {
        description: String(payload.description ?? 'Despesa da casa'),
        amountCents: Number(payload.amountCents ?? 0),
        expenseType: payload.expenseType === 'individual' ? 'individual' : 'collective',
        paidByUserId: String(payload.paidByUserId ?? auth.user.id),
        beneficiaryUserId: payload.beneficiaryUserId ? String(payload.beneficiaryUserId) : null,
        category: String(payload.category ?? 'casa'),
      });
      message = `✅ Confirmado! Despesa registrada: ${row.summary_text}`;
    } else if (row.intent === 'task_delete') {
      const taskId = String(payload.taskId ?? '');
      if (taskId) {
        await auth.db
          .prepare(`UPDATE inara_tasks SET deleted_at = ?, updated_at = ? WHERE id = ?`)
          .bind(nowIso, nowIso, taskId)
          .run();
      }
      message = `✅ Confirmado! Tarefa removida: ${row.summary_text}`;
    } else {
      message = `✅ Confirmado: ${row.summary_text}`;
    }
  }

  return NextResponse.json({ ok: true, message });
}
