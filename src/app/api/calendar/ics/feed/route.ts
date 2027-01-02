import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { validateExternalIcsUrl } from '@/core/calendar/ics';
import { generateOpaqueToken } from '@/core/db/calendarService';
import type { D1Database } from '@/core/db/d1';

export const dynamic = 'force-dynamic';

interface FeedRow {
  user_id: string;
  export_token: string;
  export_enabled: number;
  google_import_url: string;
  last_synced_at: string | null;
  last_sync_error: string;
  updated_at: string;
}

async function ensureFeedRow(db: D1Database, userId: string): Promise<FeedRow> {
  const existing = await db
    .prepare(
      `SELECT user_id, export_token, export_enabled, google_import_url, last_synced_at, last_sync_error, updated_at
         FROM calendar_ics_feeds
        WHERE user_id = ?`
    )
    .bind(userId)
    .first<FeedRow>();
  if (existing) return existing;

  const token = generateOpaqueToken(24);
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO calendar_ics_feeds
         (user_id, export_token, export_enabled, google_import_url, last_synced_at, last_sync_error, updated_at)
       VALUES (?, ?, 0, '', NULL, '', ?)`
    )
    .bind(userId, token, nowIso)
    .run();

  return {
    user_id: userId,
    export_token: token,
    export_enabled: 0,
    google_import_url: '',
    last_synced_at: null,
    last_sync_error: '',
    updated_at: nowIso,
  };
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const feed = await ensureFeedRow(auth.db, auth.user.id);
  const origin = new URL(request.url).origin;

  return NextResponse.json({
    ok: true,
    feed: {
      exportEnabled: feed.export_enabled === 1,
      exportToken: feed.export_token,
      exportUrl: `${origin}/api/calendar/ics/${feed.export_token}`,
      googleImportUrl: feed.google_import_url,
      lastSyncedAt: feed.last_synced_at,
      lastSyncError: feed.last_sync_error,
      updatedAt: feed.updated_at,
    },
  });
}

export async function PATCH(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  let body: {
    exportEnabled?: unknown;
    regenerateToken?: unknown;
    googleImportUrl?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const current = await ensureFeedRow(auth.db, auth.user.id);
  let nextUrl = current.google_import_url;

  if (typeof body.googleImportUrl === 'string') {
    const trimmed = body.googleImportUrl.trim();
    if (!trimmed) {
      nextUrl = '';
    } else {
      const check = validateExternalIcsUrl(trimmed);
      if (!check.ok) {
        return NextResponse.json({ ok: false, error: check.error }, { status: 400 });
      }
      nextUrl = check.url;
    }
  }

  const nextEnabled =
    typeof body.exportEnabled === 'boolean'
      ? body.exportEnabled
        ? 1
        : 0
      : current.export_enabled;
  const nextToken =
    body.regenerateToken === true ? generateOpaqueToken(24) : current.export_token;
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `UPDATE calendar_ics_feeds
          SET export_token = ?, export_enabled = ?, google_import_url = ?, updated_at = ?
        WHERE user_id = ?`
    )
    .bind(nextToken, nextEnabled, nextUrl, nowIso, auth.user.id)
    .run();

  const origin = new URL(request.url).origin;
  return NextResponse.json({
    ok: true,
    feed: {
      exportEnabled: nextEnabled === 1,
      exportToken: nextToken,
      exportUrl: `${origin}/api/calendar/ics/${nextToken}`,
      googleImportUrl: nextUrl,
      lastSyncedAt: current.last_synced_at,
      lastSyncError: current.last_sync_error,
      updatedAt: nowIso,
    },
  });
}
