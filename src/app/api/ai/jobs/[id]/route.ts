import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { computeNextRunAt, type JobActionType } from '@/core/cron/schedule';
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
      `SELECT id, name, action_type, schedule_hhmm, days_of_week_json, enabled, trigger_on_all_completed, last_run_at
         FROM ai_scheduled_jobs
        WHERE id = ? AND user_id = ?`
    )
    .bind(id, auth.user.id)
    .first<{
      id: string;
      name: string;
      action_type: JobActionType;
      schedule_hhmm: string;
      days_of_week_json: string;
      enabled: number;
      trigger_on_all_completed: number;
      last_run_at: string | null;
    }>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Agendamento não encontrado.' }, { status: 404 });
  }

  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name;
  const actionType =
    typeof body.actionType === 'string' ? (body.actionType.trim() as JobActionType) : existing.action_type;
  const scheduleHhmm =
    typeof body.scheduleHhmm === 'string' ? body.scheduleHhmm.trim() : existing.schedule_hhmm;

  if (!isValidHhmm(scheduleHhmm)) {
    return NextResponse.json({ ok: false, error: 'Horário inválido (use HH:MM).' }, { status: 400 });
  }

  const daysOfWeek = Array.isArray(body.daysOfWeek)
    ? body.daysOfWeek.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6)
    : (JSON.parse(existing.days_of_week_json) as number[]);
  const enabled = typeof body.enabled === 'boolean' ? (body.enabled ? 1 : 0) : existing.enabled;
  const triggerOnAllCompleted =
    typeof body.triggerOnAllCompleted === 'boolean'
      ? body.triggerOnAllCompleted
        ? 1
        : 0
      : existing.trigger_on_all_completed;

  const now = new Date();
  const nextRunAt = computeNextRunAt(scheduleHhmm, daysOfWeek, now);

  await auth.db
    .prepare(
      `UPDATE ai_scheduled_jobs
          SET name = ?, action_type = ?, schedule_hhmm = ?, days_of_week_json = ?,
              enabled = ?, trigger_on_all_completed = ?, next_run_at = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(
      name,
      actionType,
      scheduleHhmm,
      JSON.stringify(daysOfWeek),
      enabled,
      triggerOnAllCompleted,
      nextRunAt,
      now.toISOString(),
      id,
      auth.user.id
    )
    .run();

  return NextResponse.json({
    ok: true,
    job: {
      id,
      name,
      actionType,
      scheduleHhmm,
      daysOfWeek,
      enabled: enabled === 1,
      triggerOnAllCompleted: triggerOnAllCompleted === 1,
      lastRunAt: existing.last_run_at,
      nextRunAt,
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
    .prepare('DELETE FROM ai_scheduled_jobs WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return NextResponse.json({ ok: false, error: 'Agendamento não encontrado.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}
