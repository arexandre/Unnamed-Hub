import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import type { WorkerEnv } from '@/core/db/d1';
import {
  dedupeTelegramUpdate,
  processTelegramUpdate,
  verifyTelegramSecretToken,
  type TelegramUpdatePayload,
} from '@/core/inara/telegramBot';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  let env: WorkerEnv = {};
  let waitUntil: ((p: Promise<unknown>) => void) | undefined;

  try {
    const context = await getCloudflareContext({ async: true });
    env = (context?.env ?? {}) as unknown as WorkerEnv;
    if (context?.ctx && typeof context.ctx.waitUntil === 'function') {
      waitUntil = (p) => context.ctx.waitUntil(p);
    }
  } catch {
    // Outside Cloudflare Workers context.
  }

  const botToken =
    typeof env.TELEGRAM_BOT_TOKEN === 'string' && env.TELEGRAM_BOT_TOKEN.trim()
      ? env.TELEGRAM_BOT_TOKEN.trim()
      : process.env.TELEGRAM_BOT_TOKEN?.trim();
  const webhookSecret =
    typeof env.TELEGRAM_WEBHOOK_SECRET === 'string' && env.TELEGRAM_WEBHOOK_SECRET.trim()
      ? env.TELEGRAM_WEBHOOK_SECRET.trim()
      : process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

  if (!botToken || !webhookSecret || !env.DB) {
    return NextResponse.json(
      { ok: false, error: 'Webhook do Telegram não configurado.' },
      { status: 503 }
    );
  }

  const receivedSecret = request.headers.get('x-telegram-bot-api-secret-token');
  if (!verifyTelegramSecretToken(receivedSecret, webhookSecret)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let update: TelegramUpdatePayload;
  try {
    update = (await request.json()) as TelegramUpdatePayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }

  if (typeof update?.update_id !== 'number') {
    return NextResponse.json({ ok: false, error: 'Missing update_id' }, { status: 400 });
  }

  if (update.edited_message) {
    return NextResponse.json({ ok: true, ignored: 'edited_message' });
  }

  const isNew = await dedupeTelegramUpdate(env.DB, update);
  if (!isNew) {
    return NextResponse.json({ ok: true, deduped: true });
  }

  const runtimeEnv: WorkerEnv = {
    ...env,
    TELEGRAM_BOT_TOKEN: botToken,
    TELEGRAM_WEBHOOK_SECRET: webhookSecret,
  };

  const work = processTelegramUpdate(runtimeEnv, update).catch((err) => {
    console.error('Telegram update processing failed:', err instanceof Error ? err.message : err);
  });

  if (waitUntil) {
    waitUntil(work);
  } else {
    await work;
  }

  return NextResponse.json({ ok: true });
}
