import type { D1Database } from '../db/d1';
import { writeInaraBotLog } from './botLogs';

const TELEGRAM_API_BASE = 'https://api.telegram.org';
const MAX_CHUNK_LENGTH = 4000;
const MAX_MEDIA_BYTES = 4 * 1024 * 1024;
const MEDIA_TIMEOUT_MS = 8_000;
const API_TIMEOUT_MS = 6_000;

export interface TelegramInlineButton {
  text: string;
  callback_data: string;
}

export function escapeTelegramHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function chunkTelegramText(text: string, maxLength = MAX_CHUNK_LENGTH): string[] {
  const normalized = String(text ?? '').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLength) return [normalized];

  const chunks: string[] = [];
  let remaining = normalized;

  while (remaining.length > maxLength) {
    let splitIdx = remaining.lastIndexOf('\n', maxLength);
    if (splitIdx < Math.floor(maxLength * 0.4)) {
      splitIdx = remaining.lastIndexOf(' ', maxLength);
    }
    if (splitIdx < Math.floor(maxLength * 0.2)) {
      splitIdx = maxLength;
    }

    const part = remaining.slice(0, splitIdx).trim();
    if (part) chunks.push(part);
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) {
    chunks.push(remaining);
  }

  return chunks;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callTelegramApi<T = unknown>(
  token: string,
  method: string,
  payload: Record<string, unknown>,
  db?: D1Database
): Promise<{ ok: boolean; result?: T; errorCode?: number; description?: string }> {
  const url = `${TELEGRAM_API_BASE}/bot${token}/${method}`;
  let attempt = 0;

  while (attempt < 2) {
    attempt += 1;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        result?: T;
        error_code?: number;
        description?: string;
        parameters?: { retry_after?: number };
      };

      if (res.status === 429 && attempt === 1) {
        const retryAfterSec = Math.min(5, Math.max(1, Number(data.parameters?.retry_after ?? 1)));
        await sleep(retryAfterSec * 1000);
        continue;
      }

      if (!res.ok || !data.ok) {
        const desc = data.description ?? `HTTP ${res.status}`;
        await writeInaraBotLog(db, {
          level: res.status >= 500 ? 'critical' : 'error',
          category: 'telegram_api',
          message: `Telegram ${method} falhou: ${desc}`,
          details: { method, status: res.status, errorCode: data.error_code ?? res.status },
        });
        return {
          ok: false,
          errorCode: data.error_code ?? res.status,
          description: desc,
        };
      }

      return { ok: true, result: data.result };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro de rede';
      await writeInaraBotLog(db, {
        level: 'error',
        category: 'telegram_api',
        message: `Exceção em Telegram ${method}: ${msg}`,
        details: { method },
      });
      return { ok: false, description: msg };
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, description: 'Max retries reached' };
}

export async function sendTelegramMessage(input: {
  token: string;
  chatId: string | number;
  text: string;
  isPreformattedHtml?: boolean;
  replyMarkup?: { inline_keyboard: TelegramInlineButton[][] };
  replyToMessageId?: number;
  db?: D1Database;
}): Promise<{ ok: boolean; messageId?: number; description?: string }> {
  const safeText = input.isPreformattedHtml
    ? input.text
    : escapeTelegramHtml(input.text);
  const chunks = chunkTelegramText(safeText, MAX_CHUNK_LENGTH);
  if (chunks.length === 0) return { ok: true };

  let lastMessageId: number | undefined;

  for (let i = 0; i < chunks.length; i += 1) {
    const isLast = i === chunks.length - 1;
    const payload: Record<string, unknown> = {
      chat_id: input.chatId,
      text: chunks[i],
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    };
    if (i === 0 && input.replyToMessageId) {
      payload.reply_to_message_id = input.replyToMessageId;
    }
    if (isLast && input.replyMarkup) {
      payload.reply_markup = input.replyMarkup;
    }

    const res = await callTelegramApi<{ message_id?: number }>(
      input.token,
      'sendMessage',
      payload,
      input.db
    );
    if (!res.ok) {
      return { ok: false, description: res.description };
    }
    lastMessageId = res.result?.message_id;
  }

  return { ok: true, messageId: lastMessageId };
}

export async function editTelegramMessageText(input: {
  token: string;
  chatId: string | number;
  messageId: number;
  text: string;
  isPreformattedHtml?: boolean;
  replyMarkup?: { inline_keyboard: TelegramInlineButton[][] };
  db?: D1Database;
}): Promise<{ ok: boolean; description?: string }> {
  const safeText = input.isPreformattedHtml
    ? input.text
    : escapeTelegramHtml(input.text);

  return callTelegramApi(
    input.token,
    'editMessageText',
    {
      chat_id: input.chatId,
      message_id: input.messageId,
      text: safeText.slice(0, MAX_CHUNK_LENGTH),
      parse_mode: 'HTML',
      reply_markup: input.replyMarkup ?? { inline_keyboard: [] },
    },
    input.db
  );
}

export async function answerTelegramCallbackQuery(input: {
  token: string;
  callbackQueryId: string;
  text?: string;
  showAlert?: boolean;
  db?: D1Database;
}): Promise<void> {
  await callTelegramApi(
    input.token,
    'answerCallbackQuery',
    {
      callback_query_id: input.callbackQueryId,
      text: input.text,
      show_alert: Boolean(input.showAlert),
    },
    input.db
  );
}

export async function sendTelegramChatAction(input: {
  token: string;
  chatId: string | number;
  action: 'typing' | 'upload_photo' | 'record_voice';
}): Promise<void> {
  await callTelegramApi(input.token, 'sendChatAction', {
    chat_id: input.chatId,
    action: input.action,
  });
}

export async function setTelegramWebhook(input: {
  token: string;
  url: string;
  secretToken: string;
  db?: D1Database;
}): Promise<{ ok: boolean; description?: string }> {
  return callTelegramApi(
    input.token.trim(),
    'setWebhook',
    {
      url: input.url.trim(),
      secret_token: input.secretToken.trim(),
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: false,
    },
    input.db
  );
}

export interface TelegramBotIdentity {
  id: number;
  username: string;
  firstName: string;
}

export async function getTelegramMe(input: {
  token: string;
  db?: D1Database;
}): Promise<{ ok: true; bot: TelegramBotIdentity } | { ok: false; description?: string }> {
  const res = await callTelegramApi<{
    id?: number;
    username?: string;
    first_name?: string;
  }>(input.token.trim(), 'getMe', {}, input.db);
  if (!res.ok || !res.result) {
    return { ok: false, description: res.description };
  }
  return {
    ok: true,
    bot: {
      id: Number(res.result.id ?? 0),
      username: String(res.result.username ?? '').trim(),
      firstName: String(res.result.first_name ?? '').trim(),
    },
  };
}

export interface TelegramWebhookInfo {
  url: string;
  hasCustomCertificate: boolean;
  pendingUpdateCount: number;
  lastErrorDate: number | null;
  lastErrorMessage: string | null;
  ipAddress: string | null;
}

export async function getTelegramWebhookInfo(input: {
  token: string;
  db?: D1Database;
}): Promise<{ ok: true; info: TelegramWebhookInfo } | { ok: false; description?: string }> {
  const res = await callTelegramApi<{
    url?: string;
    has_custom_certificate?: boolean;
    pending_update_count?: number;
    last_error_date?: number;
    last_error_message?: string;
    ip_address?: string;
  }>(input.token.trim(), 'getWebhookInfo', {}, input.db);
  if (!res.ok || !res.result) {
    return { ok: false, description: res.description };
  }
  return {
    ok: true,
    info: {
      url: String(res.result.url ?? ''),
      hasCustomCertificate: Boolean(res.result.has_custom_certificate),
      pendingUpdateCount: Number(res.result.pending_update_count ?? 0),
      lastErrorDate:
        typeof res.result.last_error_date === 'number' ? res.result.last_error_date : null,
      lastErrorMessage:
        typeof res.result.last_error_message === 'string' && res.result.last_error_message.trim()
          ? res.result.last_error_message.trim()
          : null,
      ipAddress:
        typeof res.result.ip_address === 'string' && res.result.ip_address.trim()
          ? res.result.ip_address.trim()
          : null,
    },
  };
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export async function downloadTelegramFile(input: {
  token: string;
  fileId: string;
  defaultMimeType: string;
  db?: D1Database;
}): Promise<{ ok: true; mimeType: string; base64Data: string; sizeBytes: number } | { ok: false; error: string }> {
  const fileInfo = await callTelegramApi<{ file_path?: string; file_size?: number }>(
    input.token,
    'getFile',
    { file_id: input.fileId },
    input.db
  );

  if (!fileInfo.ok || !fileInfo.result?.file_path) {
    return { ok: false, error: fileInfo.description ?? 'Arquivo não encontrado no Telegram.' };
  }

  if (fileInfo.result.file_size && fileInfo.result.file_size > MAX_MEDIA_BYTES) {
    await writeInaraBotLog(input.db, {
      level: 'warning',
      category: 'media',
      message: `Mídia excede limite de 4 MB (${fileInfo.result.file_size} bytes).`,
      details: { fileId: input.fileId, fileSize: fileInfo.result.file_size },
    });
    return { ok: false, error: 'Arquivo muito grande (limite de 4 MB).' };
  }

  const fileUrl = `${TELEGRAM_API_BASE}/file/bot${input.token}/${fileInfo.result.file_path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MEDIA_TIMEOUT_MS);

  try {
    const res = await fetch(fileUrl, { signal: controller.signal });
    if (!res.ok) {
      return { ok: false, error: `Falha ao baixar mídia (HTTP ${res.status}).` };
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MAX_MEDIA_BYTES) {
      return { ok: false, error: 'Arquivo muito grande (limite de 4 MB).' };
    }
    const contentType = res.headers.get('content-type') || input.defaultMimeType;
    return {
      ok: true,
      mimeType: contentType.split(';')[0].trim() || input.defaultMimeType,
      base64Data: uint8ArrayToBase64(buf),
      sizeBytes: buf.byteLength,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Timeout ao baixar mídia.';
    await writeInaraBotLog(input.db, {
      level: 'error',
      category: 'media',
      message: `Erro ao baixar mídia do Telegram: ${msg}`,
    });
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}
