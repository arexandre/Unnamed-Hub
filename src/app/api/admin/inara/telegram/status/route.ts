import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { getWorkerEnv } from '@/core/db/d1';
import { saveCachedTelegramBotMeta } from '@/core/inara/autoTasks';
import {
  getTelegramMe,
  getTelegramWebhookInfo,
  type TelegramWebhookInfo,
} from '@/core/inara/telegramClient';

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

  const reqUrl = new URL(request.url);
  const expectedWebhookUrl = `${reqUrl.origin}/api/inara/telegram/webhook`;
  const level = reqUrl.searchParams.get('level')?.trim() || '';
  const category = reqUrl.searchParams.get('category')?.trim() || '';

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

  const [logsRes, linkedRes] = await Promise.all([
    (binds.length > 0 ? stmt.bind(...binds) : stmt)
      .all<{
        id: string;
        level: string;
        category: string;
        message: string;
        details_json: string;
        created_at: string;
      }>()
      .catch(() => ({ results: [] })),
    auth.db
      .prepare(
        `SELECT u.id AS user_id, u.display_name, s.telegram_username, s.telegram_chat_id
           FROM inara_resident_stats s
           JOIN users u ON u.id = s.user_id
          WHERE s.telegram_chat_id IS NOT NULL
            AND s.telegram_chat_id != ''
          ORDER BY u.display_name ASC`
      )
      .all<{
        user_id: string;
        display_name: string;
        telegram_username: string;
        telegram_chat_id: string;
      }>()
      .catch(() => ({ results: [] })),
  ]);

  let botUsername: string | null = null;
  let botName: string | null = null;
  let webhookInfo: TelegramWebhookInfo | null = null;
  let telegramApiError: string | null = null;

  if (botToken) {
    const [meRes, whRes] = await Promise.all([
      getTelegramMe({ token: botToken, db: auth.db }),
      getTelegramWebhookInfo({ token: botToken, db: auth.db }),
    ]);

    if (meRes.ok) {
      botUsername = meRes.bot.username || null;
      botName = meRes.bot.firstName || null;
      if (botUsername) {
        await saveCachedTelegramBotMeta(
          auth.db,
          { username: botUsername, firstName: botName || 'Inara' },
          auth.user.id
        ).catch(() => null);
      }
    } else {
      telegramApiError = meRes.description ?? 'Falha ao consultar getMe.';
    }

    if (whRes.ok) {
      webhookInfo = whRes.info;
    } else if (!telegramApiError) {
      telegramApiError = whRes.description ?? 'Falha ao consultar getWebhookInfo.';
    }
  }

  const webhookUrl = webhookInfo?.url ?? '';
  const webhookMatchesOrigin = Boolean(webhookUrl && webhookUrl === expectedWebhookUrl);

  return NextResponse.json({
    ok: true,
    botTokenConfigured: Boolean(botToken),
    webhookSecretConfigured: Boolean(webhookSecret),
    botUsername,
    botName,
    expectedWebhookUrl,
    webhookMatchesOrigin,
    webhookUrl: webhookInfo?.url ?? null,
    hasCustomCertificate: webhookInfo?.hasCustomCertificate ?? false,
    pendingUpdateCount: webhookInfo?.pendingUpdateCount ?? 0,
    lastErrorDate: webhookInfo?.lastErrorDate ?? null,
    lastErrorMessage: webhookInfo?.lastErrorMessage ?? null,
    ipAddress: webhookInfo?.ipAddress ?? null,
    telegramApiError,
    linkedResidents: (linkedRes.results ?? []).map((r) => ({
      userId: r.user_id,
      displayName: r.display_name,
      telegramUsername: r.telegram_username || '',
    })),
    logs: logsRes.results ?? [],
  });
}
