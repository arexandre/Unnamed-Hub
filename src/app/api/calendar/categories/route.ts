import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import type { CalendarCategoryColorToken } from '@/core/calendar/recurrence';
import { loadCalendarCategories } from '@/core/db/calendarService';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_COLORS = new Set<string>(['cobalt', 'green', 'red', 'amber', 'ink', 'plum']);

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const categories = await loadCalendarCategories(auth.db, auth.user.id);
  return NextResponse.json({ ok: true, categories });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  let body: { name?: unknown; colorToken?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 40) : '';
  if (!name) {
    return NextResponse.json({ ok: false, error: 'Informe o nome da categoria.' }, { status: 400 });
  }
  const colorToken: CalendarCategoryColorToken =
    typeof body.colorToken === 'string' && VALID_COLORS.has(body.colorToken)
      ? (body.colorToken as CalendarCategoryColorToken)
      : 'cobalt';

  const nowIso = new Date().toISOString();
  const id = createId('cat');

  await auth.db
    .prepare(
      `INSERT INTO calendar_categories (id, user_id, name, color_token, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(id, auth.user.id, name, colorToken, nowIso, nowIso)
    .run();

  return NextResponse.json(
    { ok: true, category: { id, name, colorToken, createdAt: nowIso, updatedAt: nowIso } },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  let body: { id?: unknown; name?: unknown; colorToken?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) {
    return NextResponse.json({ ok: false, error: 'Informe o id da categoria.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare('SELECT id, name, color_token FROM calendar_categories WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .first<{ id: string; name: string; color_token: CalendarCategoryColorToken }>();
  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Categoria não encontrada.' }, { status: 404 });
  }

  const name =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 40)
      : existing.name;
  const colorToken: CalendarCategoryColorToken =
    typeof body.colorToken === 'string' && VALID_COLORS.has(body.colorToken)
      ? (body.colorToken as CalendarCategoryColorToken)
      : existing.color_token;
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare('UPDATE calendar_categories SET name = ?, color_token = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .bind(name, colorToken, nowIso, id, auth.user.id)
    .run();

  return NextResponse.json({
    ok: true,
    category: { id, name, colorToken, updatedAt: nowIso },
  });
}

export async function DELETE(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  let id = url.searchParams.get('id') ?? '';
  if (!id) {
    try {
      const body = (await request.json()) as { id?: unknown };
      if (typeof body.id === 'string') id = body.id.trim();
    } catch {
      // ignore
    }
  }
  if (!id) {
    return NextResponse.json({ ok: false, error: 'Informe o id da categoria.' }, { status: 400 });
  }

  await auth.db
    .prepare('UPDATE calendar_recurring_items SET category_id = NULL WHERE category_id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();
  await auth.db
    .prepare('DELETE FROM calendar_categories WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();

  return NextResponse.json({ ok: true });
}
