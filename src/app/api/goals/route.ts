import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';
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

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'metas' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const url = new URL(request.url);
  const status = url.searchParams.get('status');
  const moduleKey = url.searchParams.get('module_key');

  const clauses: string[] = ['user_id = ?'];
  const params: unknown[] = [user.id];

  if (status && VALID_STATUSES.has(status)) {
    clauses.push('status = ?');
    params.push(status);
  }
  if (moduleKey && VALID_MODULES.has(moduleKey)) {
    clauses.push('module_key = ?');
    params.push(moduleKey);
  }

  const sql = `SELECT * FROM goals WHERE ${clauses.join(' AND ')} ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'completed' THEN 1 ELSE 2 END, updated_at DESC`;
  const res = await db.prepare(sql).bind(...params).all<GoalRow>();

  return NextResponse.json({
    ok: true,
    goals: (res.results ?? []).map(mapGoal),
  });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'metas' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) {
    return NextResponse.json({ ok: false, error: 'Informe um título para a meta.' }, { status: 400 });
  }

  const moduleKey =
    typeof body.moduleKey === 'string' && VALID_MODULES.has(body.moduleKey)
      ? (body.moduleKey as GoalModuleKey)
      : 'geral';
  const periodType =
    typeof body.periodType === 'string' && VALID_PERIODS.has(body.periodType)
      ? (body.periodType as GoalPeriodType)
      : 'weekly';
  const targetValue = Number(body.targetValue);
  if (!Number.isFinite(targetValue) || targetValue <= 0) {
    return NextResponse.json({ ok: false, error: 'A meta deve ser maior que zero.' }, { status: 400 });
  }
  const currentValueRaw = Number(body.currentValue ?? 0);
  const currentValue = Number.isFinite(currentValueRaw) ? Math.max(0, currentValueRaw) : 0;
  const unit =
    typeof body.unit === 'string' && body.unit.trim() ? body.unit.trim().slice(0, 24) : 'un.';
  const deadlineDate =
    typeof body.deadlineDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.deadlineDate)
      ? body.deadlineDate
      : null;
  const status: GoalStatus =
    typeof body.status === 'string' && VALID_STATUSES.has(body.status)
      ? (body.status as GoalStatus)
      : currentValue >= targetValue
      ? 'completed'
      : 'active';

  const id = createId('goal');
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO goals
         (id, user_id, module_key, title, target_value, current_value, unit, period_type, deadline_date, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      user.id,
      moduleKey,
      title.slice(0, 120),
      targetValue,
      currentValue,
      unit,
      periodType,
      deadlineDate,
      status,
      nowIso,
      nowIso
    )
    .run();

  const row = await db
    .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<GoalRow>();

  return NextResponse.json({ ok: true, goal: row ? mapGoal(row) : null }, { status: 201 });
}
