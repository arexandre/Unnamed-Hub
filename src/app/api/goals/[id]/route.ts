import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import type { D1Goal, GoalModuleKey, GoalPeriodType, GoalStatus } from '@/core/sprint2/types';

export const dynamic = 'force-dynamic';

const VALID_MODULES = new Set<string>(['academia', 'leitura', 'companero', 'geral']);
const VALID_PERIODS = new Set<string>(['daily', 'weekly', 'monthly', 'total']);
const VALID_STATUSES = new Set<string>(['active', 'completed', 'archived']);

interface GoalRow {
  id: string;
  user_id: string;
  module_key: GoalModuleKey;
  title: string;
  target_value: number;
  current_value: number;
  unit: string;
  period_type: GoalPeriodType;
  deadline_date: string | null;
  status: GoalStatus;
  created_at: string;
  updated_at: string;
}

function mapGoal(row: GoalRow): D1Goal {
  return {
    id: row.id,
    userId: row.user_id,
    moduleKey: row.module_key,
    title: row.title,
    targetValue: Number(row.target_value),
    currentValue: Number(row.current_value),
    unit: row.unit,
    periodType: row.period_type,
    deadlineDate: row.deadline_date,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'metas' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;

  const existing = await db
    .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<GoalRow>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Meta não encontrada.' }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : existing.title;
  const moduleKey: GoalModuleKey =
    typeof body.moduleKey === 'string' && VALID_MODULES.has(body.moduleKey)
      ? (body.moduleKey as GoalModuleKey)
      : existing.module_key;
  const periodType: GoalPeriodType =
    typeof body.periodType === 'string' && VALID_PERIODS.has(body.periodType)
      ? (body.periodType as GoalPeriodType)
      : existing.period_type;
  const unit =
    typeof body.unit === 'string' && body.unit.trim()
      ? body.unit.trim().slice(0, 24)
      : existing.unit;

  const nextTargetRaw =
    body.targetValue !== undefined ? Number(body.targetValue) : Number(existing.target_value);
  const targetValue =
    Number.isFinite(nextTargetRaw) && nextTargetRaw > 0
      ? nextTargetRaw
      : Number(existing.target_value);

  let currentValue = Number(existing.current_value);
  if (typeof body.delta === 'number' && Number.isFinite(body.delta)) {
    currentValue = Math.max(0, Math.round((currentValue + body.delta) * 100) / 100);
  } else if (body.currentValue !== undefined && Number.isFinite(Number(body.currentValue))) {
    currentValue = Math.max(0, Number(body.currentValue));
  }

  const deadlineDate =
    body.deadlineDate === null || body.deadlineDate === ''
      ? null
      : typeof body.deadlineDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.deadlineDate)
      ? body.deadlineDate
      : existing.deadline_date;

  let status: GoalStatus = existing.status;
  if (typeof body.status === 'string' && VALID_STATUSES.has(body.status)) {
    status = body.status as GoalStatus;
    if (status === 'completed' && body.currentValue === undefined && body.delta === undefined) {
      currentValue = Math.max(currentValue, targetValue);
    }
  } else if (status === 'active' && currentValue >= targetValue) {
    status = 'completed';
  }

  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `UPDATE goals
          SET module_key = ?, title = ?, target_value = ?, current_value = ?, unit = ?,
              period_type = ?, deadline_date = ?, status = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(
      moduleKey,
      title,
      targetValue,
      currentValue,
      unit,
      periodType,
      deadlineDate,
      status,
      nowIso,
      id,
      user.id
    )
    .run();

  const updated = await db
    .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<GoalRow>();

  return NextResponse.json({ ok: true, goal: updated ? mapGoal(updated) : null });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'metas' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;

  const res = await db
    .prepare('DELETE FROM goals WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return NextResponse.json({ ok: false, error: 'Meta não encontrada.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id });
}
