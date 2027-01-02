import { revertAvencaVitalityByHabitEvent } from '../avenca/hubAdapter';
import { createId } from '../id';
import { computeReadingPageRevert } from '../sprint2/leitura';
import type { ModuleId } from '../types';
import type { D1Database } from './d1';

export interface InsertHabitEventInput {
  userId: string;
  moduleId: ModuleId;
  actionType: string;
  points: number;
  logicalDate: string;
  clientEventId?: string;
  payload?: Record<string, unknown>;
  scope?: 'user' | 'household' | 'global';
  createdAt?: string;
}

export async function insertHabitEvent(
  db: D1Database,
  input: InsertHabitEventInput
): Promise<{ eventId: string; clientEventId: string; deduplicated: boolean }> {
  const clientEventId = input.clientEventId?.trim() || createId('cli');
  const id = createId('evt');
  const createdAt = input.createdAt ?? new Date().toISOString();
  const scope = input.scope ?? (input.moduleId === 'inara' ? 'household' : 'user');
  const points = Math.max(0, Math.min(20, Math.round(input.points)));

  const res = await db
    .prepare(
      `INSERT OR IGNORE INTO habit_events
         (id, client_event_id, user_id, scope, module_id, action_type, points, payload_json, logical_date, created_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`
    )
    .bind(
      id,
      clientEventId,
      input.userId,
      scope,
      input.moduleId,
      input.actionType,
      points,
      JSON.stringify(input.payload ?? {}),
      input.logicalDate,
      createdAt
    )
    .run();

  const deduplicated = (res.meta.changes ?? 0) === 0;
  if (!deduplicated) {
    return { eventId: id, clientEventId, deduplicated: false };
  }

  const stored = await db
    .prepare('SELECT id FROM habit_events WHERE client_event_id = ?')
    .bind(clientEventId)
    .first<{ id: string }>();

  return {
    eventId: stored?.id ?? id,
    clientEventId,
    deduplicated: true,
  };
}

interface ReadingSessionRevertRow {
  id: string;
  book_id: string;
  business_date: string;
  pages_read: number;
}

interface BookRevertRow {
  id: string;
  current_page: number;
  total_pages: number | null;
  status: string;
  finished_at: string | null;
}

export async function revertReadingSessionBook(
  db: D1Database,
  userId: string,
  session: ReadingSessionRevertRow,
  nowIso: string
): Promise<void> {
  const book = await db
    .prepare(
      `SELECT id, current_page, total_pages, status, finished_at
         FROM books
        WHERE id = ? AND user_id = ?`
    )
    .bind(session.book_id, userId)
    .first<BookRevertRow>();

  if (!book) return;

  const revertedPage = computeReadingPageRevert(book.current_page, session.pages_read);
  const shouldReopen =
    book.status === 'done' &&
    book.finished_at === session.business_date &&
    book.total_pages !== null &&
    revertedPage < book.total_pages;

  if (shouldReopen) {
    await db
      .prepare(
        `UPDATE books
            SET current_page = ?, status = 'reading', finished_at = NULL, updated_at = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(revertedPage, nowIso, book.id, userId)
      .run();
  } else {
    await db
      .prepare(
        `UPDATE books
            SET current_page = ?, updated_at = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(revertedPage, nowIso, book.id, userId)
      .run();
  }
}

export async function revertInaraTaskByHabitEvent(
  db: D1Database,
  habitEventId: string,
  nowIso: string
): Promise<void> {
  await db
    .prepare(
      `UPDATE inara_task_meta
          SET board_status = 'todo',
              updated_at = ?
        WHERE task_id IN (
          SELECT id FROM inara_tasks WHERE habit_event_id = ? AND deleted_at IS NULL
        )`
    )
    .bind(nowIso, habitEventId)
    .run()
    .catch(() => undefined);

  await db
    .prepare(
      `UPDATE inara_tasks
          SET status = 'todo',
              completed_by_user_id = NULL,
              completed_at = NULL,
              habit_event_id = NULL,
              updated_at = ?
        WHERE habit_event_id = ? AND deleted_at IS NULL`
    )
    .bind(nowIso, habitEventId)
    .run();
}

export async function cascadeSoftDeleteByHabitEvent(
  db: D1Database,
  userId: string,
  habitEventId: string,
  nowIso: string
): Promise<void> {
  await db
    .prepare(
      `UPDATE gym_workouts
          SET deleted_at = ?
        WHERE habit_event_id = ? AND user_id = ? AND deleted_at IS NULL`
    )
    .bind(nowIso, habitEventId, userId)
    .run();

  const readingSession = await db
    .prepare(
      `SELECT id, book_id, business_date, pages_read
         FROM reading_sessions
        WHERE habit_event_id = ? AND user_id = ? AND deleted_at IS NULL
        LIMIT 1`
    )
    .bind(habitEventId, userId)
    .first<ReadingSessionRevertRow>();

  if (readingSession) {
    await db
      .prepare(
        `UPDATE reading_sessions
            SET deleted_at = ?
          WHERE id = ? AND user_id = ? AND deleted_at IS NULL`
      )
      .bind(nowIso, readingSession.id, userId)
      .run();
    await revertReadingSessionBook(db, userId, readingSession, nowIso);
  }

  await db
    .prepare(
      `UPDATE nutrition_logs
          SET deleted_at = ?
        WHERE habit_event_id = ? AND user_id = ? AND deleted_at IS NULL`
    )
    .bind(nowIso, habitEventId, userId)
    .run();

  await db
    .prepare(
      `UPDATE avenca_logs
          SET deleted_at = ?, updated_at = ?
        WHERE habit_event_id = ? AND user_id = ? AND deleted_at IS NULL`
    )
    .bind(nowIso, nowIso, habitEventId, userId)
    .run();

  await revertAvencaVitalityByHabitEvent(db, userId, habitEventId, nowIso);

  await revertInaraTaskByHabitEvent(db, habitEventId, nowIso);
}
