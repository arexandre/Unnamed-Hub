import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { computeReadingPeriodTotals } from '@/core/sprint2/leitura';
import type { BookStatus, D1Book, D1ReadingSession } from '@/core/sprint2/types';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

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

interface ReadingSessionRow {
  id: string;
  book_id: string;
  book_title: string | null;
  book_author: string | null;
  business_date: string;
  pages_read: number;
  end_page: number;
  minutes: number | null;
  note: string;
  habit_event_id: string | null;
  deleted_at: string | null;
  created_at: string;
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'leitura' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const url = new URL(request.url);
  const dateParam = url.searchParams.get('date');
  const logicalToday =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getLogicalDate(new Date());

  const [booksRes, sessionsRes] = await Promise.all([
    db
      .prepare(
        `SELECT * FROM books
          WHERE user_id = ?
          ORDER BY CASE status WHEN 'reading' THEN 0 WHEN 'want' THEN 1 WHEN 'paused' THEN 2 ELSE 3 END,
                   updated_at DESC`
      )
      .bind(user.id)
      .all<BookRow>(),
    db
      .prepare(
        `SELECT rs.id, rs.book_id, b.title AS book_title, b.author AS book_author,
                rs.business_date, rs.pages_read, rs.end_page, rs.minutes, rs.note,
                rs.habit_event_id, rs.deleted_at, rs.created_at
           FROM reading_sessions rs
           LEFT JOIN books b ON b.id = rs.book_id
          WHERE rs.user_id = ? AND rs.deleted_at IS NULL
          ORDER BY rs.business_date DESC, rs.created_at DESC
          LIMIT 60`
      )
      .bind(user.id)
      .all<ReadingSessionRow>(),
  ]);

  const books: D1Book[] = (booksRes.results ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    author: row.author ?? '',
    totalPages: row.total_pages !== null ? Number(row.total_pages) : null,
    currentPage: Number(row.current_page ?? 0),
    status: row.status,
    rating: row.rating !== null ? Number(row.rating) : null,
    notes: row.notes ?? '',
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const sessions: D1ReadingSession[] = (sessionsRes.results ?? []).map((row) => ({
    id: row.id,
    bookId: row.book_id,
    bookTitle: row.book_title ?? 'Livro removido',
    bookAuthor: row.book_author ?? '',
    businessDate: row.business_date,
    pagesRead: Number(row.pages_read ?? 0),
    endPage: Number(row.end_page ?? 0),
    minutes: row.minutes !== null ? Number(row.minutes) : null,
    note: row.note ?? '',
    habitEventId: row.habit_event_id,
    createdAt: row.created_at,
  }));

  const totals = computeReadingPeriodTotals(sessions, logicalToday);

  return NextResponse.json({
    ok: true,
    logicalToday,
    books,
    sessions,
    totals,
  });
}
