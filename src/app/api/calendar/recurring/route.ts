import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { isValidHhmm } from '@/core/calendar/availabilityEngine';
import { isValidIsoDate, type RecurrenceType } from '@/core/calendar/recurrence';
import { mapRecurringRow, type RecurringItemRow } from '@/core/db/calendarService';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_RECURRENCE = new Set<string>([
  'none',
  'daily',
  'weekly',
  'monthly_day',
  'monthly_last_business_day',
  'yearly',
]);

function sanitizeDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  for (const v of raw) {
    const n = Number(v);
    if (Number.isInteger(n) && n >= 0 && n <= 6) seen.add(n);
  }
  return [...seen].sort((a, b) => a - b);
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const res = await auth.db
    .prepare(
      `SELECT r.id, r.user_id, r.title, r.category_id,
              c.name AS category_name, c.color_token AS category_color,
              r.start_date, r.end_date, r.start_time, r.end_time,
              r.recurrence_type, r.recurrence_days_json, r.recurrence_day_of_month,
              r.is_actionable, r.blocks_inara, r.is_household, r.notes,
              r.created_at, r.updated_at
         FROM calendar_recurring_items r
         LEFT JOIN calendar_categories c ON c.id = r.category_id
        WHERE r.user_id = ? AND r.deleted_at IS NULL
        ORDER BY r.start_date ASC, r.title ASC`
    )
    .bind(auth.user.id)
    .all<RecurringItemRow>();

  return NextResponse.json({
    ok: true,
    items: (res.results ?? []).map(mapRecurringRow),
  });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  let body: {
    title?: unknown;
    categoryId?: unknown;
    startDate?: unknown;
    endDate?: unknown;
    startTime?: unknown;
    endTime?: unknown;
    recurrenceType?: unknown;
    recurrenceDays?: unknown;
    recurrenceDayOfMonth?: unknown;
    isActionable?: unknown;
    blocksInara?: unknown;
    isHousehold?: unknown;
    notes?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  if (!title) {
    return NextResponse.json({ ok: false, error: 'Informe o título.' }, { status: 400 });
  }
  const startDate = typeof body.startDate === 'string' ? body.startDate.trim() : '';
  if (!isValidIsoDate(startDate)) {
    return NextResponse.json({ ok: false, error: 'Data inicial inválida.' }, { status: 400 });
  }
  const endDate =
    typeof body.endDate === 'string' && body.endDate.trim() && isValidIsoDate(body.endDate.trim())
      ? body.endDate.trim()
      : null;
  if (endDate && endDate < startDate) {
    return NextResponse.json({ ok: false, error: 'Data final deve ser >= inicial.' }, { status: 400 });
  }

  const startTime =
    typeof body.startTime === 'string' && isValidHhmm(body.startTime.trim())
      ? body.startTime.trim()
      : null;
  const endTime =
    typeof body.endTime === 'string' && isValidHhmm(body.endTime.trim())
      ? body.endTime.trim()
      : null;

  const recRaw = typeof body.recurrenceType === 'string' ? body.recurrenceType.trim() : 'none';
  const recurrenceType: RecurrenceType = VALID_RECURRENCE.has(recRaw)
    ? (recRaw as RecurrenceType)
    : 'none';
  const recurrenceDays = sanitizeDays(body.recurrenceDays);
  const recurrenceDayOfMonth =
    body.recurrenceDayOfMonth !== undefined && body.recurrenceDayOfMonth !== null
      ? Math.max(1, Math.min(31, Math.round(Number(body.recurrenceDayOfMonth))))
      : null;

  const categoryId =
    typeof body.categoryId === 'string' && body.categoryId.trim() ? body.categoryId.trim() : null;
  const isActionable = body.isActionable === false ? 0 : 1;
  const blocksInara = body.blocksInara === true ? 1 : 0;
  const isHousehold = body.isHousehold === true && auth.user.inHousehold ? 1 : 0;
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';
  const nowIso = new Date().toISOString();
  const id = createId('rec');

  await auth.db
    .prepare(
      `INSERT INTO calendar_recurring_items
         (id, user_id, title, category_id, start_date, end_date, start_time, end_time,
          recurrence_type, recurrence_days_json, recurrence_day_of_month,
          is_actionable, blocks_inara, is_household, notes, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      title,
      categoryId,
      startDate,
      endDate,
      startTime,
      endTime,
      recurrenceType,
      JSON.stringify(recurrenceDays),
      Number.isFinite(recurrenceDayOfMonth) ? recurrenceDayOfMonth : null,
      isActionable,
      blocksInara,
      isHousehold,
      notes,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      item: {
        id,
        userId: auth.user.id,
        title,
        categoryId,
        startDate,
        endDate,
        startTime,
        endTime,
        recurrenceType,
        recurrenceDays,
        recurrenceDayOfMonth: Number.isFinite(recurrenceDayOfMonth) ? recurrenceDayOfMonth : null,
        isActionable: isActionable === 1,
        blocksInara: blocksInara === 1,
        isHousehold: isHousehold === 1,
        notes,
      },
    },
    { status: 201 }
  );
}
