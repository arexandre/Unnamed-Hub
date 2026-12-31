import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { resolveUserSettings } from '@/core/settings/cascade';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { user, db } = auth;

  const [settings, timeWindows, habitEvents, dailySignals, memoryDocs, jobs, suggestions] =
    await Promise.all([
      resolveUserSettings(db, user.id),
      db.prepare('SELECT * FROM time_windows WHERE user_id = ? ORDER BY sort_order ASC').bind(user.id).all(),
      db.prepare('SELECT * FROM habit_events WHERE user_id = ? ORDER BY created_at DESC').bind(user.id).all(),
      db.prepare('SELECT * FROM daily_signals WHERE user_id = ? ORDER BY logical_date DESC').bind(user.id).all(),
      db.prepare('SELECT * FROM ai_memory_docs WHERE user_id = ? ORDER BY sector_key ASC').bind(user.id).all(),
      db.prepare('SELECT * FROM ai_scheduled_jobs WHERE user_id = ? ORDER BY schedule_hhmm ASC').bind(user.id).all(),
      db.prepare('SELECT * FROM ai_suggestions WHERE user_id = ? ORDER BY created_at DESC').bind(user.id).all(),
    ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    schemaVersion: 'sprint-1',
    user,
    settings,
    timeWindows: timeWindows.results ?? [],
    habitEvents: habitEvents.results ?? [],
    dailySignals: dailySignals.results ?? [],
    aiMemoryDocs: memoryDocs.results ?? [],
    aiScheduledJobs: jobs.results ?? [],
    aiSuggestions: suggestions.results ?? [],
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="hub-export-${user.username}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
