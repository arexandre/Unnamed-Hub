import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';
import type { BookStatus } from '@/core/sprint2/types';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set<string>(['reading', 'want', 'done', 'paused']);

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'leitura' });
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
    return NextResponse.json({ ok: false, error: 'Informe o título do livro.' }, { status: 400 });
  }

  const author = typeof body.author === 'string' ? body.author.trim().slice(0, 120) : '';
  const totalRaw =
    body.totalPages !== undefined && body.totalPages !== null && body.totalPages !== ''
      ? Math.round(Number(body.totalPages))
      : null;
  const totalPages =
    totalRaw !== null && Number.isFinite(totalRaw) && totalRaw > 0 ? totalRaw : null;

  const currentRaw =
    body.currentPage !== undefined && body.currentPage !== null && body.currentPage !== ''
      ? Math.round(Number(body.currentPage))
      : 0;
  let currentPage = Number.isFinite(currentRaw) ? Math.max(0, currentRaw) : 0;
  if (totalPages !== null && currentPage > totalPages) {
    currentPage = totalPages;
  }

  const status: BookStatus =
    typeof body.status === 'string' && VALID_STATUSES.has(body.status)
      ? (body.status as BookStatus)
      : 'reading';

  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
  const ratingRaw =
    body.rating !== undefined && body.rating !== null && body.rating !== ''
      ? Math.round(Number(body.rating))
      : null;
  const rating =
    ratingRaw !== null && Number.isFinite(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 5
      ? ratingRaw
      : null;

  const logicalToday = getLogicalDate(new Date());
  const startedAt = status === 'reading' || status === 'done' ? logicalToday : null;
  const finishedAt = status === 'done' ? logicalToday : null;
  if (status === 'done' && totalPages !== null) {
    currentPage = totalPages;
  }

  const id = createId('bk');
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO books
         (id, user_id, title, author, total_pages, current_page, status, rating, notes, started_at, finished_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      user.id,
      title.slice(0, 160),
      author,
      totalPages,
      currentPage,
      status,
      rating,
      notes,
      startedAt,
      finishedAt,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      book: {
        id,
        title: title.slice(0, 160),
        author,
        totalPages,
        currentPage,
        status,
        rating,
        notes,
        startedAt,
        finishedAt,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    },
    { status: 201 }
  );
}
