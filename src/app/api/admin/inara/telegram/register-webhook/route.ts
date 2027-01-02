import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { getWorkerEnv } from '@/core/db/d1';
import { saveCachedTelegramBotMeta } from '@/core/inara/autoTasks';
import { writeInaraBotLog } from '@/core/inara/botLogs';
import {
  getTelegramMe,
  getTelegramWebhookInfo,
  setTelegramWebhook,
} from '@/core/inara/telegramClient';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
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

  if (!botToken || !webhookSecret) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Configure TELEGRAM_BOT_TOKEN e TELEGRAM_WEBHOOK_SECRET no Worker antes de registrar.',
      },
      { status: 400 }
    );
  }

  const origin = new URL(request.url).origin;
  const webhookUrl = `${origin}/api/inara/telegram/webhook`;

  const result = await setTelegramWebhook({
    token: botToken,
    url: webhookUrl,
    secretToken: webhookSecret,
    db: auth.db,
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.description ?? 'Falha ao registrar webhook.' },
      { status: 502 }
    );
  }

  const [meRes, infoRes] = await Promise.all([
    getTelegramMe({ token: botToken, db: auth.db }),
    getTelegramWebhookInfo({ token: botToken, db: auth.db }),
  ]);

  if (meRes.ok && meRes.bot.username) {
    await saveCachedTelegramBotMeta(
      auth.db,
      { username: meRes.bot.username, firstName: meRes.bot.firstName || 'Inara' },
      auth.user.id
    ).catch(() => null);
  }

  await writeInaraBotLog(auth.db, {
    level: 'info',
    category: 'telegram_api',
    message: `Webhook registrado em ${webhookUrl}`,
    details: {
      webhookMatchesOrigin: infoRes.ok ? infoRes.info.url === webhookUrl : false,
      pendingUpdateCount: infoRes.ok ? infoRes.info.pendingUpdateCount : null,
    },
  });

  return NextResponse.json({
    ok: true,
    webhookUrl,
    botUsername: meRes.ok ? meRes.bot.username : null,
    botName: meRes.ok ? meRes.bot.firstName : null,
    webhookInfo: infoRes.ok ? infoRes.info : null,
  });
}
