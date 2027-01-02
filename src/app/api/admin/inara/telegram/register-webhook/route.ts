import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { getWorkerEnv } from '@/core/db/d1';
import { setTelegramWebhook } from '@/core/inara/telegramClient';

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

  return NextResponse.json({
    ok: true,
    webhookUrl,
  });
}
