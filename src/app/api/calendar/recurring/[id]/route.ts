import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { isValidHhmm } from '@/core/calendar/availabilityEngine';
import { isValidIsoDate, type RecurrenceType } from '@/core/calendar/recurrence';

export const dynamic = 'force-dynamic';

const VALID_RECURRENCE = new Set<string>([
  'none',
  'daily',
  'weekly',
  'monthly_day',
  'monthly_last_business_day',
  'yearly',
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare('SELECT * FROM calendar_recurring_items WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .bind(id, auth.user.id)
    .first<Record<string, unknown>>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Item não encontrado.' }, { status: 404 });
  }

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : String(existing.title);
  const startDate =
    typeof body.startDate === 'string' && isValidIsoDate(body.startDate.trim())
      ? body.startDate.trim()
      : String(existing.start_date);
  const endDate =
    body.endDate === null || body.endDate === ''
      ? null
      : typeof body.endDate === 'string' && isValidIsoDate(body.endDate.trim())
      ? body.endDate.trim()
      : (existing.end_date as string | null);
  const startTime =
    body.startTime === null || body.startTime === ''
      ? null
      : typeof body.startTime === 'string' && isValidHhmm(body.startTime.trim())
      ? body.startTime.trim()
      : (existing.start_time as string | null);
  const endTime =
    body.endTime === null || body.endTime === ''
      ? null
      : typeof body.endTime === 'string' && isValidHhmm(body.endTime.trim())
      ? body.endTime.trim()
      : (existing.end_time as string | null);
  const recurrenceType: RecurrenceType =
    typeof body.recurrenceType === 'string' && VALID_RECURRENCE.has(body.recurrenceType)
      ? (body.recurrenceType as RecurrenceType)
      : (existing.recurrence_type as RecurrenceType);
  const recurrenceDaysJson = Array.isArray(body.recurrenceDays)
    ? JSON.stringify(
        [...new Set(body.recurrenceDays.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort(
          (a, b) => a - b
        )
      )
    : String(existing.recurrence_days_json ?? '[]');
  const recurrenceDayOfMonth =
    body.recurrenceDayOfMonth === null
      ? null
      : body.recurrenceDayOfMonth !== undefined
      ? Math.max(1, Math.min(31, Math.round(Number(body.recurrenceDayOfMonth))))
      : (existing.recurrence_day_of_month as number | null);
  const categoryId =
    body.categoryId === null || body.categoryId === ''
      ? null
      : typeof body.categoryId === 'string'
      ? body.categoryId.trim()
      : (existing.category_id as string | null);
  const isActionable =
    typeof body.isActionable === 'boolean' ? (body.isActionable ? 1 : 0) : Number(existing.is_actionable);
  const blocksInara =
    typeof body.blocksInara === 'boolean' ? (body.blocksInara ? 1 : 0) : Number(existing.blocks_inara);
  const isHousehold =
    typeof body.isHousehold === 'boolean'
      ? body.isHousehold && auth.user.inHousehold
        ? 1
        : 0
      : Number(existing.is_household);
  const notes =
    typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : String(existing.notes ?? '');

  await auth.db
    .prepare(
      `UPDATE calendar_recurring_items
          SET title = ?, category_id = ?, start_date = ?, end_date = ?, start_time = ?, end_time = ?,
              recurrence_type = ?, recurrence_days_json = ?, recurrence_day_of_month = ?,
              is_actionable = ?, blocks_inara = ?, is_household = ?, notes = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(
      title,
      categoryId,
      startDate,
      endDate,
      startTime,
      endTime,
      recurrenceType,
      recurrenceDaysJson,
      recurrenceDayOfMonth,
      isActionable,
      blocksInara,
      isHousehold,
      notes,
      new Date().toISOString(),
      id,
      auth.user.id
    )
    .run();

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const nowIso = new Date().toISOString();
  await auth.db
    .prepare(
      'UPDATE calendar_recurring_items SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?'
    )
    .bind(nowIso, nowIso, id, auth.user.id)
    .run();

  return NextResponse.json({ ok: true });
}
