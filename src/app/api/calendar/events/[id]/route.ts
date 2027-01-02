import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import type { CalendarCategoryKey } from '@/core/sprint3/calendar';

export const dynamic = 'force-dynamic';

const VALID_CATEGORIES = new Set<string>(['pessoal', 'casa', 'saude', 'estudo', 'trabalho']);

interface CalEventRow {
  id: string;
  user_id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  category: CalendarCategoryKey;
  notes: string;
  is_household: number;
  created_at: string;
  updated_at: string;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;
  const existing = await db
    .prepare('SELECT * FROM calendar_events WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .bind(id, user.id)
    .first<CalEventRow>();
  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Compromisso não encontrado.' }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 140)
      : existing.title;
  const eventDate =
    typeof body.eventDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.eventDate)
      ? body.eventDate
      : existing.event_date;
  const startTime =
    body.startTime === null || body.startTime === ''
      ? null
      : typeof body.startTime === 'string' && /^\d{2}:\d{2}$/.test(body.startTime.trim())
      ? body.startTime.trim()
      : existing.start_time;
  const category: CalendarCategoryKey =
    typeof body.category === 'string' && VALID_CATEGORIES.has(body.category)
      ? (body.category as CalendarCategoryKey)
      : existing.category;
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : existing.notes;
  const isHousehold =
    typeof body.isHousehold === 'boolean'
      ? body.isHousehold && (user.inHousehold || user.role === 'admin')
        ? 1
        : 0
      : existing.is_household;
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `UPDATE calendar_events
          SET title = ?, event_date = ?, start_time = ?, category = ?, notes = ?, is_household = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(title, eventDate, startTime, category, notes, isHousehold, nowIso, id, user.id)
    .run();

  return NextResponse.json({
    ok: true,
    event: {
      id,
      title,
      eventDate,
      startTime,
      category,
      notes,
      isHousehold: isHousehold === 1,
      createdAt: existing.created_at,
      updatedAt: nowIso,
    },
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;
  const nowIso = new Date().toISOString();

  const res = await db
    .prepare(
      `UPDATE calendar_events SET deleted_at = ?, updated_at = ?
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL`
    )
    .bind(nowIso, nowIso, id, user.id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return NextResponse.json({ ok: false, error: 'Compromisso não encontrado.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id, deletedAt: nowIso });
}
