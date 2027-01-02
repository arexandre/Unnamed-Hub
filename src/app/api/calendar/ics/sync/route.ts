import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { parseIcsEvents, validateExternalIcsUrl } from '@/core/calendar/ics';
import { createId } from '@/core/id';
import { addLogicalDays, getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

const MAX_ICS_BYTES = 1_048_576; // 1 MB cap

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const feed = await auth.db
    .prepare('SELECT google_import_url FROM calendar_ics_feeds WHERE user_id = ?')
    .bind(auth.user.id)
    .first<{ google_import_url: string }>();

  let rawUrl = feed?.google_import_url?.trim() ?? '';
  try {
    const body = (await request.json()) as { googleImportUrl?: unknown };
    if (typeof body?.googleImportUrl === 'string' && body.googleImportUrl.trim()) {
      rawUrl = body.googleImportUrl.trim();
    }
  } catch {
    // empty body ok
  }

  const check = validateExternalIcsUrl(rawUrl);
  const nowIso = new Date().toISOString();
  if (!check.ok) {
    await auth.db
      .prepare('UPDATE calendar_ics_feeds SET last_sync_error = ?, updated_at = ? WHERE user_id = ?')
      .bind(check.error, nowIso, auth.user.id)
      .run();
    return NextResponse.json({ ok: false, error: check.error }, { status: 400 });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  let icsText = '';

  try {
    const res = await fetch(check.url, {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
      headers: { Accept: 'text/calendar, text/plain, */*' },
    });

    if (!res.ok) {
      throw new Error(`Servidor remoto respondeu HTTP ${res.status}.`);
    }

    const contentLength = Number(res.headers.get('content-length') ?? '0');
    if (contentLength > MAX_ICS_BYTES) {
      throw new Error('Arquivo .ics excede o limite de 1 MB.');
    }

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > MAX_ICS_BYTES) {
      throw new Error('Arquivo .ics excede o limite de 1 MB.');
    }
    icsText = new TextDecoder('utf-8').decode(buffer);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Tempo limite excedido ao baixar o feed .ics.'
          : err.message
        : 'Falha ao sincronizar o Google Agenda.';
    await auth.db
      .prepare(
        `UPDATE calendar_ics_feeds
            SET last_sync_error = ?, updated_at = ?
          WHERE user_id = ?`
      )
      .bind(message.slice(0, 200), nowIso, auth.user.id)
      .run();
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  } finally {
    clearTimeout(timeoutId);
  }

  const today = getLogicalDate(new Date());
  const fromDate = addLogicalDays(today, -30);
  const toDate = addLogicalDays(today, 180);
  const parsed = parseIcsEvents(icsText, { fromDate, toDate }).slice(0, 500);

  await auth.db
    .prepare('DELETE FROM calendar_external_events WHERE user_id = ?')
    .bind(auth.user.id)
    .run();

  const batch = parsed.map((ev) =>
    auth.db
      .prepare(
        `INSERT INTO calendar_external_events
           (id, user_id, external_uid, title, event_date, start_time, end_time, is_all_day, blocks_inara, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .bind(
        createId('ext'),
        auth.user.id,
        ev.externalUid.slice(0, 180),
        ev.title.slice(0, 160),
        ev.eventDate,
        ev.startTime,
        ev.endTime,
        ev.isAllDay ? 1 : 0,
        nowIso
      )
  );

  for (let i = 0; i < batch.length; i += 40) {
    await auth.db.batch(batch.slice(i, i + 40));
  }

  await auth.db
    .prepare(
      `UPDATE calendar_ics_feeds
          SET google_import_url = ?, last_synced_at = ?, last_sync_error = '', updated_at = ?
        WHERE user_id = ?`
    )
    .bind(check.url, nowIso, nowIso, auth.user.id)
    .run();

  return NextResponse.json({
    ok: true,
    importedCount: parsed.length,
    lastSyncedAt: nowIso,
  });
}
