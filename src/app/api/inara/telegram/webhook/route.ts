import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import type { WorkerEnv } from '@/core/db/d1';
import { writeInaraBotLog } from '@/core/inara/botLogs';
import {
  dedupeTelegramUpdate,
  processTelegramUpdate,
  verifyTelegramSecretToken,
  type TelegramUpdatePayload,
} from '@/core/inara/telegramBot';

export const dynamic = 'force-dynamic';

function readTrimmedSecret(
  cfValue: unknown,
  processValue: string | undefined
): string | undefined {
  if (typeof cfValue === 'string' && cfValue.trim().length > 0) {
    return cfValue.trim();
  }
  if (typeof processValue === 'string' && processValue.trim().length > 0) {
    return processValue.trim();
  }
  return undefined;
}

export async function POST(request: Request) {
  let env: WorkerEnv = {};

  try {
    const context = await getCloudflareContext({ async: true });
    env = (context?.env ?? {}) as unknown as WorkerEnv;
  } catch {
    // Outside Cloudflare Workers context (local Node runtime).
  }

  const botToken = readTrimmedSecret(env.TELEGRAM_BOT_TOKEN, process.env.TELEGRAM_BOT_TOKEN);
  const webhookSecret = readTrimmedSecret(
    env.TELEGRAM_WEBHOOK_SECRET,
    process.env.TELEGRAM_WEBHOOK_SECRET
  );

  if (!botToken || !webhookSecret || !env.DB) {
    if (env.DB) {
      await writeInaraBotLog(env.DB, {
        level: 'error',
        category: 'auth',
        message: 'Webhook rejeitado: TELEGRAM_BOT_TOKEN ou TELEGRAM_WEBHOOK_SECRET ausente.',
      });
    }
    return NextResponse.json(
      { ok: false, error: 'Webhook do Telegram não configurado.' },
      { status: 503 }
    );
  }

  const receivedSecret = request.headers.get('x-telegram-bot-api-secret-token');
  if (!verifyTelegramSecretToken(receivedSecret, webhookSecret)) {
    await writeInaraBotLog(env.DB, {
      level: 'warning',
      category: 'auth',
      message: 'Webhook rejeitado: secret inválido ou ausente',
      details: { hasHeader: Boolean(receivedSecret) },
    });
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let update: TelegramUpdatePayload;
    try {
      update = (await request.json()) as TelegramUpdatePayload;
    } catch {
      await writeInaraBotLog(env.DB, {
        level: 'warning',
        category: 'parsing',
        message: 'Webhook recebeu JSON inválido.',
      });
      return NextResponse.json({ ok: true, ignored: 'invalid_json' });
    }

    if (typeof update?.update_id !== 'number') {
      await writeInaraBotLog(env.DB, {
        level: 'warning',
        category: 'parsing',
        message: 'Webhook recebeu payload sem update_id numérico.',
      });
      return NextResponse.json({ ok: true, ignored: 'missing_update_id' });
    }

    if (update.edited_message) {
      return NextResponse.json({ ok: true, ignored: 'edited_message' });
    }

    const isNew = await dedupeTelegramUpdate(env.DB, update, async (err) => {
      await writeInaraBotLog(env.DB, {
        level: 'warning',
        category: 'db',
        message: `Erro ao gravar dedupe inara_tg_updates: ${err instanceof Error ? err.message : 'erro'}`,
        details: { updateId: update.update_id },
      });
    });

    if (!isNew) {
      return NextResponse.json({ ok: true, deduped: true });
    }

    const runtimeEnv: WorkerEnv = {
      ...env,
      TELEGRAM_BOT_TOKEN: botToken,
      TELEGRAM_WEBHOOK_SECRET: webhookSecret,
      GEMINI_API_KEY: readTrimmedSecret(env.GEMINI_API_KEY, process.env.GEMINI_API_KEY),
      GEMINI_MODEL: readTrimmedSecret(env.GEMINI_MODEL, process.env.GEMINI_MODEL),
      GEMINI_MODEL_LITE: readTrimmedSecret(env.GEMINI_MODEL_LITE, process.env.GEMINI_MODEL_LITE),
      AI_FEATURES_ENABLED: readTrimmedSecret(
        env.AI_FEATURES_ENABLED,
        process.env.AI_FEATURES_ENABLED
      ),
    };

    // Synchronous await (no ctx.waitUntil) so Cloudflare Workers/OpenNext never cancels Telegram fetch early.
    await processTelegramUpdate(runtimeEnv, update);
  } catch (err) {
    await writeInaraBotLog(env.DB, {
      level: 'error',
      category: 'telegram_api',
      message: `Falha ao processar update do Telegram: ${err instanceof Error ? err.message : 'erro desconhecido'}`,
    });
  }

  return NextResponse.json({ ok: true });
}
