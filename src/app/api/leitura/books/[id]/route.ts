import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import type { BookStatus } from '@/core/sprint2/types';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set<string>(['reading', 'want', 'done', 'paused']);

interface BookRow {
  id: string;
  title: string;
  author: string;
  total_pages: number | null;
  current_page: number;
  status: BookStatus;
  rating: number | null;
  notes: string;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'leitura' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;

  const existing = await db
    .prepare('SELECT * FROM books WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<BookRow>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Livro não encontrado.' }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 160)
      : existing.title;
  const author =
    typeof body.author === 'string' ? body.author.trim().slice(0, 120) : existing.author;

  let totalPages = existing.total_pages !== null ? Number(existing.total_pages) : null;
  if (body.totalPages !== undefined) {
    if (body.totalPages === null || body.totalPages === '') {
      totalPages = null;
    } else {
      const parsed = Math.round(Number(body.totalPages));
      if (Number.isFinite(parsed) && parsed > 0) totalPages = parsed;
    }
  }

  let currentPage =
    body.currentPage !== undefined && Number.isFinite(Number(body.currentPage))
      ? Math.max(0, Math.round(Number(body.currentPage)))
      : Number(existing.current_page ?? 0);

  const status: BookStatus =
    typeof body.status === 'string' && VALID_STATUSES.has(body.status)
      ? (body.status as BookStatus)
      : existing.status;

  if (status === 'done' && totalPages !== null && body.currentPage === undefined) {
    currentPage = totalPages;
  } else if (totalPages !== null && currentPage > totalPages) {
    currentPage = totalPages;
  }

  const logicalToday = getLogicalDate(new Date());
  const startedAt =
    existing.started_at ?? (status === 'reading' || status === 'done' ? logicalToday : null);
  const finishedAt =
    status === 'done' ? existing.finished_at ?? logicalToday : null;

  let rating = existing.rating !== null ? Number(existing.rating) : null;
  if (body.rating !== undefined) {
    if (body.rating === null || body.rating === '') {
      rating = null;
    } else {
      const r = Math.round(Number(body.rating));
      rating = Number.isFinite(r) && r >= 1 && r <= 5 ? r : rating;
    }
  }

  const notes =
    typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : existing.notes;
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `UPDATE books
          SET title = ?, author = ?, total_pages = ?, current_page = ?, status = ?,
              rating = ?, notes = ?, started_at = ?, finished_at = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(
      title,
      author,
      totalPages,
      currentPage,
      status,
      rating,
      notes,
      startedAt,
      finishedAt,
      nowIso,
      id,
      user.id
    )
    .run();

  return NextResponse.json({
    ok: true,
    book: {
      id,
      title,
      author,
      totalPages,
      currentPage,
      status,
      rating,
      notes,
      startedAt,
      finishedAt,
      createdAt: existing.created_at,
      updatedAt: nowIso,
    },
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'leitura' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;

  const res = await db
    .prepare('DELETE FROM books WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return NextResponse.json({ ok: false, error: 'Livro não encontrado.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id });
}
