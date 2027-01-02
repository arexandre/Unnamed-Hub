import { NextResponse } from 'next/server';
import { generateIcsCalendar, type IcsExportEvent } from '@/core/calendar/ics';
import { expandRecurringItems } from '@/core/calendar/recurrence';
import { mapRecurringRow, type RecurringItemRow } from '@/core/db/calendarService';
import { getD1Database } from '@/core/db/d1';
import { addLogicalDays, getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || !/^[a-zA-Z0-9_-]{16,128}$/.test(token)) {
    return new NextResponse('Feed inválido.', { status: 404 });
  }

  let db;
  try {
    db = await getD1Database();
  } catch {
    return new NextResponse('Serviço indisponível.', { status: 503 });
  }

  const feed = await db
    .prepare(
      `SELECT f.user_id, f.export_enabled, u.display_name, u.in_household
         FROM calendar_ics_feeds f
         JOIN users u ON u.id = f.user_id
        WHERE f.export_token = ?`
    )
    .bind(token)
    .first<{
      user_id: string;
      export_enabled: number;
      display_name: string;
      in_household: number;
    }>();

  if (!feed || feed.export_enabled !== 1) {
    return new NextResponse('Feed não encontrado ou desativado.', { status: 404 });
  }

  const fromDate = getLogicalDate(new Date());
  const toDate = addLogicalDays(fromDate, 90);

  const [eventsRes, recurringRes, inaraRes, goalsRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, title, event_date, start_time, notes
           FROM calendar_events
          WHERE (user_id = ? OR (? = 1 AND is_household = 1))
            AND deleted_at IS NULL
            AND event_date >= ? AND event_date <= ?`
      )
      .bind(feed.user_id, feed.in_household, fromDate, toDate)
      .all<{ id: string; title: string; event_date: string; start_time: string | null; notes: string }>(),
    db
      .prepare(
        `SELECT r.id, r.user_id, r.title, r.category_id, c.name AS category_name, c.color_token AS category_color,
                r.start_date, r.end_date, r.start_time, r.end_time, r.recurrence_type,
                r.recurrence_days_json, r.recurrence_day_of_month, r.is_actionable,
                r.blocks_inara, r.is_household, r.notes, r.created_at, r.updated_at
           FROM calendar_recurring_items r
           LEFT JOIN calendar_categories c ON c.id = r.category_id
          WHERE r.user_id = ? AND r.deleted_at IS NULL`
      )
      .bind(feed.user_id)
      .all<RecurringItemRow>(),
    feed.in_household === 1
      ? db
          .prepare(
            `SELECT id, title, area, due_date
               FROM inara_tasks
              WHERE deleted_at IS NULL AND status != 'done'
                AND due_date >= ? AND due_date <= ?`
          )
          .bind(fromDate, toDate)
          .all<{ id: string; title: string; area: string; due_date: string }>()
      : Promise.resolve({ results: [] as { id: string; title: string; area: string; due_date: string }[] }),
    db
      .prepare(
        `SELECT id, title, module_key, deadline_date
           FROM goals
          WHERE user_id = ? AND status = 'active'
            AND deadline_date >= ? AND deadline_date <= ?`
      )
      .bind(feed.user_id, fromDate, toDate)
      .all<{ id: string; title: string; module_key: string; deadline_date: string }>(),
  ]);

  const exportEvents: IcsExportEvent[] = [];

  for (const ev of eventsRes.results ?? []) {
    exportEvents.push({
      uid: `hub-ev-${ev.id}@unnamed-hub`,
      title: ev.title,
      description: ev.notes || 'Compromisso do Hub',
      date: ev.event_date,
      startTime: ev.start_time,
    });
  }

  const expanded = expandRecurringItems(
    (recurringRes.results ?? []).map(mapRecurringRow),
    [],
    fromDate,
    toDate
  );
  for (const occ of expanded) {
    exportEvents.push({
      uid: `hub-rec-${occ.itemId}-${occ.occurrenceDate}@unnamed-hub`,
      title: occ.categoryName ? `[${occ.categoryName}] ${occ.title}` : occ.title,
      description: occ.notes || 'Rotina recorrente do Hub',
      date: occ.occurrenceDate,
      startTime: occ.startTime,
      endTime: occ.endTime,
    });
  }

  for (const task of inaraRes.results ?? []) {
    exportEvents.push({
      uid: `hub-inara-${task.id}@unnamed-hub`,
      title: `Casa: ${task.title}`,
      description: `Área: ${task.area}`,
      date: task.due_date,
    });
  }

  for (const goal of goalsRes.results ?? []) {
    exportEvents.push({
      uid: `hub-goal-${goal.id}@unnamed-hub`,
      title: `Meta: ${goal.title}`,
      description: `Módulo: ${goal.module_key}`,
      date: goal.deadline_date,
    });
  }

  const body = generateIcsCalendar(exportEvents, `Hub — ${feed.display_name}`);

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="unnamed-hub.ics"',
      'Cache-Control': 'private, max-age=300',
      'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
    },
  });
}
