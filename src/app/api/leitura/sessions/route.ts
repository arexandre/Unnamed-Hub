import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { insertHabitEvent } from '@/core/db/habitEventHelper';
import { createId } from '@/core/id';
import { computeReadingSessionDelta, type ReadingInputMode } from '@/core/sprint2/leitura';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

interface BookRow {
  id: string;
  title: string;
  author: string;
  total_pages: number | null;
  current_page: number;
  status: string;
  started_at: string | null;
  finished_at: string | null;
}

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

  const bookId = typeof body.bookId === 'string' ? body.bookId.trim() : '';
  let book: BookRow | null = null;
  if (bookId) {
    book = await db
      .prepare('SELECT * FROM books WHERE id = ? AND user_id = ?')
      .bind(bookId, user.id)
      .first<BookRow>();
  } else {
    book = await db
      .prepare(
        `SELECT * FROM books WHERE user_id = ? AND status = 'reading' ORDER BY updated_at DESC LIMIT 1`
      )
      .bind(user.id)
      .first<BookRow>();
  }

  if (!book) {
    return NextResponse.json(
      { ok: false, error: 'Nenhum livro ativo encontrado. Adicione um livro na estante.' },
      { status: 404 }
    );
  }

  const mode: ReadingInputMode = body.mode === 'end_page' ? 'end_page' : 'pages_read';
  const value = Number(body.value);

  const delta = computeReadingSessionDelta({
    currentPage: Number(book.current_page ?? 0),
    totalPages: book.total_pages !== null ? Number(book.total_pages) : null,
    mode,
    value,
  });

  if (!delta.ok) {
    return NextResponse.json({ ok: false, error: delta.error }, { status: 400 });
  }

  const businessDate =
    typeof body.businessDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.businessDate)
      ? body.businessDate
      : getLogicalDate(new Date());

  const minutesRaw =
    body.minutes !== undefined && body.minutes !== null && body.minutes !== ''
      ? Math.round(Number(body.minutes))
      : null;
  const minutes =
    minutesRaw !== null && Number.isFinite(minutesRaw) && minutesRaw > 0
      ? Math.min(600, minutesRaw)
      : null;

  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 600) : '';
  const markCompleted = body.markCompleted !== false && delta.reachedEnd;
  const nowIso = new Date().toISOString();
  const id = createId('rs');

  const evt = await insertHabitEvent(db, {
    userId: user.id,
    moduleId: 'leitura',
    actionType: 'sessao_leitura',
    points: 2,
    logicalDate: businessDate,
    payload: {
      label: `Leitura (+${delta.pagesRead} págs)`,
      sessionId: id,
      bookId: book.id,
      bookTitle: book.title,
      pagesRead: delta.pagesRead,
      endPage: delta.newCurrentPage,
    },
    createdAt: nowIso,
  });

  await db
    .prepare(
      `INSERT INTO reading_sessions
         (id, user_id, book_id, business_date, pages_read, end_page, minutes, note, habit_event_id, deleted_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
    )
    .bind(
      id,
      user.id,
      book.id,
      businessDate,
      delta.pagesRead,
      delta.newCurrentPage,
      minutes,
      note,
      evt.eventId,
      nowIso
    )
    .run();

  const nextStatus = markCompleted ? 'done' : book.status === 'want' ? 'reading' : book.status;
  const nextStarted = book.started_at ?? businessDate;
  const nextFinished = markCompleted ? businessDate : book.finished_at;

  await db
    .prepare(
      `UPDATE books
          SET current_page = ?, status = ?, started_at = ?, finished_at = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(delta.newCurrentPage, nextStatus, nextStarted, nextFinished, nowIso, book.id, user.id)
    .run();

  return NextResponse.json(
    {
      ok: true,
      session: {
        id,
        bookId: book.id,
        bookTitle: book.title,
        bookAuthor: book.author ?? '',
        businessDate,
        pagesRead: delta.pagesRead,
        endPage: delta.newCurrentPage,
        minutes,
        note,
        habitEventId: evt.eventId,
        createdAt: nowIso,
      },
      reachedEnd: delta.reachedEnd,
      markedCompleted: markCompleted,
      eventId: evt.eventId,
      clientEventId: evt.clientEventId,
    },
    { status: 201 }
  );
}
