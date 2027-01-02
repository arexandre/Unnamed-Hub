import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';
import type { CalendarCategoryKey } from '@/core/sprint3/calendar';

export const dynamic = 'force-dynamic';

const VALID_CATEGORIES = new Set<string>(['pessoal', 'casa', 'saude', 'estudo', 'trabalho']);

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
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
    return NextResponse.json({ ok: false, error: 'Informe o título do compromisso.' }, { status: 400 });
  }
  const eventDate = typeof body.eventDate === 'string' ? body.eventDate.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    return NextResponse.json({ ok: false, error: 'Informe uma data válida.' }, { status: 400 });
  }

  const startTime =
    typeof body.startTime === 'string' && /^\d{2}:\d{2}$/.test(body.startTime.trim())
      ? body.startTime.trim()
      : null;
  const category: CalendarCategoryKey =
    typeof body.category === 'string' && VALID_CATEGORIES.has(body.category)
      ? (body.category as CalendarCategoryKey)
      : 'pessoal';
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
  const isHousehold = body.isHousehold === true && (user.inHousehold || user.role === 'admin') ? 1 : 0;

  const id = createId('cev');
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO calendar_events
         (id, user_id, title, event_date, start_time, category, notes, is_household, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    )
    .bind(id, user.id, title.slice(0, 140), eventDate, startTime, category, notes, isHousehold, nowIso, nowIso)
    .run();

  return NextResponse.json(
    {
      ok: true,
      event: {
        id,
        title: title.slice(0, 140),
        eventDate,
        startTime,
        category,
        notes,
        isHousehold: isHousehold === 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    },
    { status: 201 }
  );
}
