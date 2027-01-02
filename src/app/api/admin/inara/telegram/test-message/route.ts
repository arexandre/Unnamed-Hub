import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { getWorkerEnv } from '@/core/db/d1';
import { writeInaraBotLog } from '@/core/inara/botLogs';
import { sendTelegramMessage } from '@/core/inara/telegramClient';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const env = await getWorkerEnv();
  const botToken =
    typeof env.TELEGRAM_BOT_TOKEN === 'string' && env.TELEGRAM_BOT_TOKEN.trim()
      ? env.TELEGRAM_BOT_TOKEN.trim()
      : process.env.TELEGRAM_BOT_TOKEN?.trim();

  if (!botToken) {
    return NextResponse.json(
      { ok: false, error: 'TELEGRAM_BOT_TOKEN não configurado.' },
      { status: 400 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    userId?: string;
    text?: string;
  };

  const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : '';

  const row = targetUserId
    ? await auth.db
        .prepare(
          `SELECT u.id AS user_id, u.display_name, s.telegram_chat_id
             FROM inara_resident_stats s
             JOIN users u ON u.id = s.user_id
            WHERE s.user_id = ?
              AND s.telegram_chat_id IS NOT NULL
              AND s.telegram_chat_id != ''
            LIMIT 1`
        )
        .bind(targetUserId)
        .first<{ user_id: string; display_name: string; telegram_chat_id: string }>()
    : await auth.db
        .prepare(
          `SELECT u.id AS user_id, u.display_name, s.telegram_chat_id
             FROM inara_resident_stats s
             JOIN users u ON u.id = s.user_id
            WHERE s.telegram_chat_id IS NOT NULL
              AND s.telegram_chat_id != ''
            ORDER BY u.display_name ASC
            LIMIT 1`
        )
        .first<{ user_id: string; display_name: string; telegram_chat_id: string }>();

  if (!row) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Nenhum morador com Telegram vinculado encontrado para envio de teste.',
      },
      { status: 404 }
    );
  }

  const customText =
    typeof body.text === 'string' && body.text.trim()
      ? body.text.trim().slice(0, 400)
      : `✅ Teste de envio da Inara (${new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })}). Seu Telegram está conectado e respondendo normalmente!`;

  const sent = await sendTelegramMessage({
    token: botToken,
    chatId: row.telegram_chat_id,
    text: customText,
    db: auth.db,
  });

  await writeInaraBotLog(auth.db, {
    level: sent.ok ? 'info' : 'error',
    category: 'telegram_api',
    message: sent.ok
      ? `Mensagem de teste enviada para ${row.display_name}.`
      : `Falha no envio de teste para ${row.display_name}: ${sent.description ?? 'erro'}`,
    details: { userId: row.user_id, ok: sent.ok },
  });

  if (!sent.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: sent.description ?? 'Falha ao enviar mensagem de teste no Telegram.',
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    sentTo: row.display_name,
    messageId: sent.messageId ?? null,
  });
}
