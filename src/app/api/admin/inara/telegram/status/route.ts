import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { getWorkerEnv } from '@/core/db/d1';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const env = await getWorkerEnv();
  const botToken =
    typeof env.TELEGRAM_BOT_TOKEN === 'string' && env.TELEGRAM_BOT_TOKEN.trim()
      ? env.TELEGRAM_BOT_TOKEN.trim()
      : process.env.TELEGRAM_BOT_TOKEN?.trim();
  const webhookSecret =
    typeof env.TELEGRAM_WEBHOOK_SECRET === 'string' && env.TELEGRAM_WEBHOOK_SECRET.trim()
      ? env.TELEGRAM_WEBHOOK_SECRET.trim()
      : process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

  const url = new URL(request.url);
  const level = url.searchParams.get('level')?.trim() || '';
  const category = url.searchParams.get('category')?.trim() || '';

  const conditions: string[] = [];
  const binds: unknown[] = [];
  if (level) {
    conditions.push('level = ?');
    binds.push(level);
  }
  if (category) {
    conditions.push('category = ?');
    binds.push(category);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const stmt = auth.db.prepare(
    `SELECT id, level, category, message, details_json, created_at
       FROM inara_bot_logs
      ${whereSql}
      ORDER BY created_at DESC
      LIMIT 100`
  );

  const logsRes = await (binds.length > 0 ? stmt.bind(...binds) : stmt)
    .all<{
      id: string;
      level: string;
      category: string;
      message: string;
      details_json: string;
      created_at: string;
    }>()
    .catch(() => ({ results: [] }));

  return NextResponse.json({
    ok: true,
    botTokenConfigured: Boolean(botToken),
    webhookSecretConfigured: Boolean(webhookSecret),
    logs: logsRes.results ?? [],
  });
}
