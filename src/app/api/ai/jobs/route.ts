import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { computeNextRunAt, type JobActionType } from '@/core/cron/schedule';
import { createId } from '@/core/id';
import { isValidHhmm } from '@/core/timeWindows';

export const dynamic = 'force-dynamic';

const VALID_ACTIONS = new Set<JobActionType>([
  'nightly_digest',
  'weekly_review',
  'auto_achievements_check',
  'email_digest',
]);

function mapJob(row: Record<string, unknown>) {
  let daysOfWeek: number[] = [0, 1, 2, 3, 4, 5, 6];
  try {
    const parsed = JSON.parse(String(row.days_of_week_json ?? '[]'));
    if (Array.isArray(parsed)) daysOfWeek = parsed.filter((n) => typeof n === 'number');
  } catch {
    daysOfWeek = [0, 1, 2, 3, 4, 5, 6];
  }
  return {
    id: row.id,
    name: row.name,
    actionType: row.action_type,
    scheduleHhmm: row.schedule_hhmm,
    daysOfWeek,
    enabled: row.enabled === 1,
    triggerOnAllCompleted: row.trigger_on_all_completed === 1,
    lastRunAt: row.last_run_at,
    nextRunAt: row.next_run_at,
  };
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const res = await auth.db
    .prepare(
      `SELECT id, name, action_type, schedule_hhmm, days_of_week_json,
              enabled, trigger_on_all_completed, last_run_at, next_run_at
         FROM ai_scheduled_jobs
        WHERE user_id = ?
        ORDER BY schedule_hhmm ASC, name ASC`
    )
    .bind(auth.user.id)
    .all();

  return NextResponse.json({ ok: true, jobs: (res.results ?? []).map(mapJob) });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const actionType = typeof body.actionType === 'string' ? (body.actionType.trim() as JobActionType) : 'nightly_digest';
  const scheduleHhmm = typeof body.scheduleHhmm === 'string' ? body.scheduleHhmm.trim() : '';
  const daysOfWeek = Array.isArray(body.daysOfWeek)
    ? body.daysOfWeek.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6)
    : [0, 1, 2, 3, 4, 5, 6];
  const triggerOnAllCompleted = body.triggerOnAllCompleted === true ? 1 : 0;

  if (!name || !VALID_ACTIONS.has(actionType) || !isValidHhmm(scheduleHhmm)) {
    return NextResponse.json(
      { ok: false, error: 'Nome, ação e horário HH:MM válidos são obrigatórios.' },
      { status: 400 }
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const nextRunAt = computeNextRunAt(scheduleHhmm, daysOfWeek, now);
  const id = createId('job');

  await auth.db
    .prepare(
      `INSERT INTO ai_scheduled_jobs
         (id, user_id, name, action_type, schedule_hhmm, days_of_week_json, enabled, trigger_on_all_completed, last_run_at, next_run_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, NULL, ?, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      name,
      actionType,
      scheduleHhmm,
      JSON.stringify(daysOfWeek),
      triggerOnAllCompleted,
      nextRunAt,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      job: {
        id,
        name,
        actionType,
        scheduleHhmm,
        daysOfWeek,
        enabled: true,
        triggerOnAllCompleted: triggerOnAllCompleted === 1,
        lastRunAt: null,
        nextRunAt,
      },
    },
    { status: 201 }
  );
}
