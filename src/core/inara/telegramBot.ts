import { createId } from '../id';
import { executeTrackedGeminiCall, GeminiClientError } from '../ai/geminiClient';
import type { D1Database, WorkerEnv } from '../db/d1';
import { getLogicalDate } from '../time';
import { formatSaoPauloHhmm } from '../timeWindows';
import { writeInaraBotLog } from './botLogs';
import {
  createHouseExpense,
  createInaraTaskV2,
  getActiveHouseholdResidents,
  getOrInitHouseSettings,
  listHouseExpensesAndSettlement,
  listInaraTasksV2,
  pickFairAssigneeForTask,
  redeemTelegramLinkCode,
  updateInaraTaskV2,
} from './inaraRepo';
import {
  buildInaraSystemPrompt,
  parseInaraModelResponse,
  type InaraBotAction,
} from './personaPrompt';
import { formatCentsToBrl, parseCurrencyToCents } from './settlement';
import {
  dedupeTelegramUpdate,
  resolvePendingActionAtomic,
  verifyTelegramSecretToken,
} from './telegramGuards';
import {
  answerTelegramCallbackQuery,
  downloadTelegramFile,
  editTelegramMessageText,
  sendTelegramChatAction,
  sendTelegramMessage,
} from './telegramClient';

export { dedupeTelegramUpdate, resolvePendingActionAtomic, verifyTelegramSecretToken };

export interface TelegramUserObj {
  id: number;
  username?: string;
  first_name?: string;
}

export interface TelegramMessageObj {
  message_id: number;
  from?: TelegramUserObj;
  chat: { id: number; type: string };
  text?: string;
  caption?: string;
  voice?: { file_id: string; mime_type?: string };
  audio?: { file_id: string; mime_type?: string };
  photo?: Array<{ file_id: string; file_size?: number }>;
}

export interface TelegramCallbackQueryObj {
  id: string;
  from: TelegramUserObj;
  message?: {
    message_id: number;
    chat: { id: number };
    text?: string;
  };
  data?: string;
}

export interface TelegramUpdatePayload {
  update_id: number;
  message?: TelegramMessageObj;
  edited_message?: TelegramMessageObj;
  callback_query?: TelegramCallbackQueryObj;
}

async function resolveLinkedResident(
  db: D1Database,
  telegramUserId: string
): Promise<{
  userId: string;
  displayName: string;
  aiEnabled: boolean;
  aiDailyLimit: number;
  personalContext: string;
  foodRestrictions: string;
} | null> {
  const row = await db
    .prepare(
      `SELECT u.id AS user_id, u.display_name, u.ai_enabled, u.ai_daily_limit,
              COALESCE(s.personal_context, '') AS personal_context,
              COALESCE(s.food_restrictions, '') AS food_restrictions
         FROM inara_resident_stats s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN auth_users au ON au.id = u.id
        WHERE s.telegram_user_id = ?
          AND u.in_household = 1
          AND u.role != 'admin'
          AND (au.id IS NULL OR au.is_active = 1)
        LIMIT 1`
    )
    .bind(telegramUserId)
    .first<{
      user_id: string;
      display_name: string;
      ai_enabled: number;
      ai_daily_limit: number;
      personal_context: string;
      food_restrictions: string;
    }>();

  if (!row) return null;
  return {
    userId: row.user_id,
    displayName: row.display_name,
    aiEnabled: row.ai_enabled === 1,
    aiDailyLimit: Number(row.ai_daily_limit ?? 25),
    personalContext: row.personal_context ?? '',
    foodRestrictions: row.food_restrictions ?? '',
  };
}

async function handleCallbackQuery(
  db: D1Database,
  token: string,
  cq: TelegramCallbackQueryObj
): Promise<void> {
  const data = String(cq.data ?? '');
  const tgUserId = String(cq.from.id);
  const chatId = cq.message?.chat?.id;
  const messageId = cq.message?.message_id;

  const isConfirm = data.startsWith('confirm:');
  const isCancel = data.startsWith('cancel:');
  if (!isConfirm && !isCancel) {
    await answerTelegramCallbackQuery({
      token,
      callbackQueryId: cq.id,
      text: 'Ação desconhecida.',
      db,
    });
    return;
  }

  const actionId = data.slice(data.indexOf(':') + 1).trim();
  const decision = isConfirm ? 'approved' : 'rejected';

  const resolved = await resolvePendingActionAtomic(db, {
    actionId,
    decision,
    telegramUserId: tgUserId,
  });

  if (!resolved.ok) {
    await answerTelegramCallbackQuery({
      token,
      callbackQueryId: cq.id,
      text: resolved.reason,
      showAlert: true,
      db,
    });
    return;
  }

  let finalText = '';

  if (decision === 'rejected') {
    finalText = `❌ Ação cancelada: ${resolved.action.summaryText}`;
  } else {
    try {
      if (resolved.action.intent === 'expense_create') {
        const p = resolved.action.payload;
        await createHouseExpense(db, {
          description: String(p.description ?? 'Despesa da casa'),
          amountCents: Number(p.amountCents ?? 0),
          expenseType: p.expenseType === 'individual' ? 'individual' : 'collective',
          paidByUserId: String(p.paidByUserId ?? resolved.action.userId),
          beneficiaryUserId: p.beneficiaryUserId ? String(p.beneficiaryUserId) : null,
          category: String(p.category ?? 'casa'),
        });
        finalText = `✅ Confirmado! Despesa registrada: ${resolved.action.summaryText}`;
      } else if (resolved.action.intent === 'task_delete') {
        const taskId = String(resolved.action.payload.taskId ?? '');
        if (taskId) {
          await db
            .prepare(`UPDATE inara_tasks SET deleted_at = ?, updated_at = ? WHERE id = ?`)
            .bind(new Date().toISOString(), new Date().toISOString(), taskId)
            .run();
        }
        finalText = `✅ Confirmado! Tarefa removida: ${resolved.action.summaryText}`;
      } else {
        finalText = `✅ Confirmado: ${resolved.action.summaryText}`;
      }
    } catch (err) {
      await writeInaraBotLog(db, {
        level: 'error',
        category: 'db',
        message: `Erro ao executar ação confirmada ${resolved.action.intent}: ${err instanceof Error ? err.message : 'erro'}`,
      });
      finalText = `⚠️ Confirmação registrada, mas houve um erro ao aplicar no banco.`;
    }
  }

  await answerTelegramCallbackQuery({
    token,
    callbackQueryId: cq.id,
    text: decision === 'approved' ? 'Confirmado!' : 'Cancelado.',
    db,
  });

  if (chatId && messageId) {
    await editTelegramMessageText({
      token,
      chatId,
      messageId,
      text: finalText,
      db,
    });
  }
}

async function formatShoppingListMessage(db: D1Database): Promise<string> {
  const rows = await db
    .prepare(
      `SELECT s.name, s.category, s.quantity, COALESCE(m.urgency, 'Normal') AS urgency
         FROM inara_shopping_items s
         LEFT JOIN inara_shopping_meta m ON m.item_id = s.id
        WHERE s.is_checked = 0
        ORDER BY
          CASE COALESCE(m.urgency, 'Normal') WHEN 'Alta' THEN 0 WHEN 'Normal' THEN 1 ELSE 2 END,
          s.category ASC,
          s.name ASC
        LIMIT 60`
    )
    .all<{ name: string; category: string; quantity: string; urgency: string }>();

  const items = rows.results ?? [];
  if (items.length === 0) {
    return '🛒 A lista de compras está vazia no momento!';
  }

  const lines = items.map((item) => {
    const urg = item.urgency === 'Alta' ? '🔴 ' : '';
    const qty = item.quantity ? ` (${item.quantity})` : '';
    return `• ${urg}${item.name}${qty} [${item.category}]`;
  });

  return `🛒 Lista de Compras (${items.length}):\n\n${lines.join('\n')}`;
}

async function formatTasksListMessage(db: D1Database): Promise<string> {
  const tasks = await listInaraTasksV2(db, { includeArchived: false });
  const open = tasks.filter((t) => t.boardStatus !== 'done');
  if (open.length === 0) {
    return '✅ Nenhuma tarefa aberta na casa agora!';
  }

  const lines = open.slice(0, 25).map((t) => {
    const seq = `#${String(t.seqId).padStart(4, '0')}`;
    const owner = t.assignedToName || 'sem dono';
    const due = t.dueDate ? ` · ${t.dueDate}` : '';
    return `• ${seq} ${t.title} — ${owner}${due}`;
  });

  return `📋 Tarefas da Casa (${open.length} abertas):\n\n${lines.join('\n')}`;
}

async function formatBalanceMessage(db: D1Database): Promise<string> {
  const { settlement } = await listHouseExpensesAndSettlement(db);
  if (settlement.totalPendingCents === 0) {
    return '💸 Tudo zerado! Nenhuma despesa pendente de acerto na casa.';
  }

  const balLines = settlement.balances.map((b) => {
    const sign = b.netCents > 0 ? '+' : '';
    return `• ${b.displayName}: ${sign}${formatCentsToBrl(b.netCents)}`;
  });

  const transferLines =
    settlement.transfers.length > 0
      ? settlement.transfers.map(
          (t) => `➡️ ${t.fromName} paga ${formatCentsToBrl(t.amountCents)} para ${t.toName}`
        )
      : ['Nenhuma transferência necessária.'];

  return [
    `💰 Acerto da Casa (Pendente: ${formatCentsToBrl(settlement.totalPendingCents)})`,
    '',
    'Saldos líquidos:',
    ...balLines,
    '',
    'Plano mínimo de acerto:',
    ...transferLines,
  ].join('\n');
}

async function executeActionIntent(
  db: D1Database,
  resident: { userId: string; displayName: string },
  telegramUserId: string,
  chatId: string,
  action: InaraBotAction
): Promise<{
  extraNote?: string;
  pendingConfirmation?: { id: string; summaryText: string };
}> {
  const p = action.params;

  switch (action.intent) {
    case 'task_create': {
      const title = String(p.title ?? '').trim();
      if (!title) return {};
      const assignMode = String(p.assignMode ?? 'fair');
      let assignedToUserId: string | null = null;
      if (assignMode === 'self') {
        assignedToUserId = resident.userId;
      } else if (assignMode === 'user' && typeof p.assignedToUserId === 'string') {
        assignedToUserId = p.assignedToUserId;
      } else {
        const picked = await pickFairAssigneeForTask(db, title);
        assignedToUserId = picked?.userId ?? resident.userId;
      }

      const created = await createInaraTaskV2(db, resident.userId, {
        title,
        area: typeof p.area === 'string' ? p.area : 'geral',
        priority:
          p.priority === 'high' || p.priority === 'low' ? p.priority : 'normal',
        weight: typeof p.weight === 'number' ? p.weight : 2,
        dueDate: typeof p.dueDate === 'string' ? p.dueDate : null,
        dueTime: typeof p.dueTime === 'string' ? p.dueTime : null,
        assignedToUserId,
      });
      return {
        extraNote: `📌 Tarefa #${String(created.seqId).padStart(4, '0')} criada (${created.assignedToName || 'casa'}).`,
      };
    }

    case 'task_update': {
      const tasks = await listInaraTasksV2(db, { includeArchived: true });
      const target =
        typeof p.taskId === 'string'
          ? tasks.find((t) => t.id === p.taskId)
          : typeof p.seqId === 'number'
            ? tasks.find((t) => t.seqId === p.seqId)
            : null;
      if (!target) return {};

      const boardStatus =
        p.boardStatus === 'backlog' ||
        p.boardStatus === 'todo' ||
        p.boardStatus === 'in_progress' ||
        p.boardStatus === 'done'
          ? p.boardStatus
          : undefined;

      await updateInaraTaskV2(db, resident.userId, target.id, {
        boardStatus,
        title: typeof p.title === 'string' ? p.title : undefined,
        assignedToUserId:
          typeof p.assignedToUserId === 'string' ? p.assignedToUserId : undefined,
      });
      return {
        extraNote: `🔄 Tarefa #${String(target.seqId).padStart(4, '0')} atualizada.`,
      };
    }

    case 'task_delete': {
      const tasks = await listInaraTasksV2(db, { includeArchived: true });
      const target =
        typeof p.taskId === 'string'
          ? tasks.find((t) => t.id === p.taskId)
          : typeof p.seqId === 'number'
            ? tasks.find((t) => t.seqId === p.seqId)
            : null;
      if (!target) return {};

      const actionId = createId('ipa');
      const summaryText = `Excluir tarefa #${String(target.seqId).padStart(4, '0')} "${target.title}"`;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

      await db
        .prepare(
          `INSERT INTO inara_pending_actions
             (id, user_id, telegram_user_id, chat_id, intent, summary_text, payload_json, status, expires_at, created_at)
           VALUES (?, ?, ?, ?, 'task_delete', ?, ?, 'pending', ?, ?)`
        )
        .bind(
          actionId,
          resident.userId,
          telegramUserId,
          chatId,
          summaryText,
          JSON.stringify({ taskId: target.id, seqId: target.seqId }),
          expiresAt,
          now.toISOString()
        )
        .run();

      return { pendingConfirmation: { id: actionId, summaryText } };
    }

    case 'task_list': {
      return { extraNote: await formatTasksListMessage(db) };
    }

    case 'shopping_list': {
      return { extraNote: await formatShoppingListMessage(db) };
    }

    case 'shopping_add': {
      const items = Array.isArray(p.items) ? p.items : [];
      const nowIso = new Date().toISOString();
      let addedCount = 0;

      for (const raw of items) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const name = String(item.name ?? '').trim();
        if (!name) continue;

        const existing = await db
          .prepare(
            `SELECT id FROM inara_shopping_items WHERE LOWER(name) = LOWER(?) AND is_checked = 0 LIMIT 1`
          )
          .bind(name)
          .first<{ id: string }>();
        if (existing) continue;

        const id = createId('ish');
        const category = ['mercado', 'limpeza', 'hortifruti', 'pets', 'farmacia', 'casa'].includes(
          String(item.category ?? '')
        )
          ? String(item.category)
          : 'mercado';
        const urgency = ['Alta', 'Normal', 'Baixa'].includes(String(item.urgency ?? ''))
          ? String(item.urgency)
          : 'Normal';

        await db.batch([
          db
            .prepare(
              `INSERT INTO inara_shopping_items
                 (id, name, category, quantity, is_checked, is_recurring, added_by_user_id, updated_at, created_at)
               VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?)`
            )
            .bind(
              id,
              name.slice(0, 120),
              category,
              String(item.quantity ?? '').slice(0, 40),
              resident.userId,
              nowIso,
              nowIso
            ),
          db
            .prepare(
              `INSERT INTO inara_shopping_meta (item_id, urgency, estimated_price_cents, notes, updated_at)
               VALUES (?, ?, 0, '', ?)`
            )
            .bind(id, urgency, nowIso),
        ]);
        addedCount += 1;
      }
      return addedCount > 0
        ? { extraNote: `🛒 ${addedCount} item(ns) adicionado(s) à lista.` }
        : {};
    }

    case 'shopping_done': {
      const names = Array.isArray(p.names) ? p.names : [];
      const nowIso = new Date().toISOString();
      let checked = 0;
      for (const n of names) {
        const clean = String(n ?? '').trim();
        if (!clean) continue;
        const res = await db
          .prepare(
            `UPDATE inara_shopping_items
                SET is_checked = 1, checked_by_user_id = ?, updated_at = ?
              WHERE LOWER(name) LIKE LOWER(?) AND is_checked = 0`
          )
          .bind(resident.userId, nowIso, `%${clean}%`)
          .run();
        checked += Number(res.meta?.changes ?? 0);
      }
      return checked > 0
        ? { extraNote: `✅ ${checked} item(ns) marcado(s) como comprado(s).` }
        : {};
    }

    case 'mural_add': {
      const body = String(p.body ?? '').trim();
      if (!body) return {};
      const nowIso = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO inara_notes (id, title, body, pinned, author_user_id, deleted_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`
        )
        .bind(
          createId('ino'),
          String(p.title ?? 'Recado do Telegram').slice(0, 100),
          body.slice(0, 2000),
          p.pinned ? 1 : 0,
          resident.userId,
          nowIso,
          nowIso
        )
        .run();
      return { extraNote: '📌 Recado fixado no Mural da Casa.' };
    }

    case 'expense_create': {
      const description = String(p.description ?? '').trim() || 'Despesa da casa';
      const amountCents =
        typeof p.amountCents === 'number' && p.amountCents > 0
          ? Math.round(p.amountCents)
          : parseCurrencyToCents(String(p.amountText ?? '0'));
      if (amountCents <= 0) return {};

      const expenseType = p.expenseType === 'individual' ? 'individual' : 'collective';
      const actionId = createId('ipa');
      const summaryText = `${description} — ${formatCentsToBrl(amountCents)} (${expenseType === 'collective' ? 'coletiva' : 'individual'})`;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

      await db
        .prepare(
          `INSERT INTO inara_pending_actions
             (id, user_id, telegram_user_id, chat_id, intent, summary_text, payload_json, status, expires_at, created_at)
           VALUES (?, ?, ?, ?, 'expense_create', ?, ?, 'pending', ?, ?)`
        )
        .bind(
          actionId,
          resident.userId,
          telegramUserId,
          chatId,
          summaryText,
          JSON.stringify({
            description,
            amountCents,
            expenseType,
            paidByUserId: resident.userId,
            beneficiaryUserId: p.beneficiaryUserId ? String(p.beneficiaryUserId) : null,
            category: String(p.category ?? 'casa'),
          }),
          expiresAt,
          now.toISOString()
        )
        .run();

      return { pendingConfirmation: { id: actionId, summaryText } };
    }

    case 'balance_check': {
      return { extraNote: await formatBalanceMessage(db) };
    }

    case 'event_create': {
      const title = String(p.title ?? '').trim();
      const eventDate = String(p.eventDate ?? '').trim();
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return {};
      const nowIso = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO calendar_events
             (id, user_id, title, event_date, start_time, category, notes, is_household, deleted_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'casa', ?, 1, NULL, ?, ?)`
        )
        .bind(
          createId('cev'),
          resident.userId,
          title.slice(0, 120),
          eventDate,
          typeof p.startTime === 'string' ? p.startTime : null,
          String(p.notes ?? '').slice(0, 500),
          nowIso,
          nowIso
        )
        .run();
      return { extraNote: `📅 Evento da casa "${title}" criado para ${eventDate}.` };
    }

    case 'chat':
    default:
      return {};
  }
}

export async function processTelegramUpdate(
  env: WorkerEnv,
  update: TelegramUpdatePayload
): Promise<void> {
  const db = env.DB;
  const token = typeof env.TELEGRAM_BOT_TOKEN === 'string' ? env.TELEGRAM_BOT_TOKEN.trim() : '';
  if (!db || !token) return;

  if (update.edited_message) {
    return;
  }

  if (update.callback_query) {
    await handleCallbackQuery(db, token, update.callback_query);
    return;
  }

  const msg = update.message;
  if (!msg || !msg.from) return;

  const tgUserId = String(msg.from.id);
  const tgUsername = msg.from.username ? `@${msg.from.username}` : msg.from.first_name || '';
  const chatId = String(msg.chat.id);
  const rawText = (msg.text ?? msg.caption ?? '').trim();

  // 1) /vincular <CODIGO> works before resident is linked (and in both private & group chats)
  if (rawText.toLowerCase().startsWith('/vincular')) {
    const code = rawText.replace(/^\/vincular(?:@\S+)?\s*/i, '').trim();
    if (!code) {
      await sendTelegramMessage({
        token,
        chatId,
        text: 'Use /vincular CODIGO com o código de 6 caracteres gerado no Hub.',
        replyToMessageId: msg.message_id,
        db,
      });
      return;
    }

    const res = await redeemTelegramLinkCode(db, code, tgUserId, chatId, tgUsername);
    await sendTelegramMessage({
      token,
      chatId,
      text: res.ok
        ? `✅ Conta vinculada com sucesso, ${res.displayName}! Agora já posso gerenciar tarefas, compras, mural e acerto com você.`
        : `⚠️ ${res.error}`,
      replyToMessageId: msg.message_id,
      db,
    });
    return;
  }

  // 2) Require linked resident for everything else
  const resident = await resolveLinkedResident(db, tgUserId);
  if (!resident) {
    await writeInaraBotLog(db, {
      level: 'warning',
      category: 'auth',
      message: `Mensagem de usuário Telegram não vinculado (${tgUserId}).`,
      details: { tgUserId, chatId },
    });
    await sendTelegramMessage({
      token,
      chatId,
      text: 'Olá! Sua conta ainda não está vinculada ao Unnamed-Hub. Gere um código em Inara > Telegram & Casa e envie /vincular CODIGO aqui.',
      replyToMessageId: msg.message_id,
      db,
    });
    return;
  }

  // Update last private chat_id if private chat
  if (msg.chat.type === 'private') {
    await db
      .prepare(`UPDATE inara_resident_stats SET telegram_chat_id = ?, updated_at = ? WHERE user_id = ?`)
      .bind(chatId, new Date().toISOString(), resident.userId)
      .run();
  }

  // 3) Fast-track "!" shortcuts (zero AI tokens)
  if (rawText.startsWith('!')) {
    const cmd = rawText.split(/\s+/)[0].toLowerCase();
    const shortcut = await db
      .prepare(`SELECT title, response_text FROM inara_shortcuts WHERE command = ? AND is_active = 1 LIMIT 1`)
      .bind(cmd)
      .first<{ title: string; response_text: string }>();

    if (shortcut) {
      await sendTelegramMessage({
        token,
        chatId,
        text: `${shortcut.title}\n\n${shortcut.response_text}`,
        replyToMessageId: msg.message_id,
        db,
      });
      return;
    }
  }

  // 4) Direct slash commands (zero AI tokens, no cooldown)
  const lowerCmd = rawText.split(/\s+/)[0].toLowerCase().replace(/@\S+$/, '');
  if (lowerCmd === '/start' || lowerCmd === '/ajuda') {
    await sendTelegramMessage({
      token,
      chatId,
      text: [
        `Olá, ${resident.displayName}! Sou a Inara 🏠`,
        '',
        'Comandos rápidos:',
        '• /lista ou /mercado — Ver lista de compras',
        '• /tarefas — Ver tarefas abertas (#0001)',
        '• /saldo — Ver acerto financeiro da casa',
        '• !atalho — Usar atalhos rápidos configurados',
        '',
        'Ou me mande texto livre, áudio ou foto de comprovante!',
      ].join('\n'),
      replyToMessageId: msg.message_id,
      db,
    });
    return;
  }

  if (lowerCmd === '/lista' || lowerCmd === '/mercado') {
    const text = await formatShoppingListMessage(db);
    await sendTelegramMessage({ token, chatId, text, replyToMessageId: msg.message_id, db });
    return;
  }

  if (lowerCmd === '/tarefas') {
    const text = await formatTasksListMessage(db);
    await sendTelegramMessage({ token, chatId, text, replyToMessageId: msg.message_id, db });
    return;
  }

  if (lowerCmd === '/saldo') {
    const text = await formatBalanceMessage(db);
    await sendTelegramMessage({ token, chatId, text, replyToMessageId: msg.message_id, db });
    return;
  }

  // 5) Multimodal download (voice/audio/photo) + Gemini AI
  await sendTelegramChatAction({ token, chatId, action: 'typing' });

  let inlineMedia: { mimeType: string; base64Data: string } | undefined;
  let userPromptText = rawText;

  if (msg.voice?.file_id || msg.audio?.file_id) {
    const fileId = msg.voice?.file_id || msg.audio?.file_id || '';
    const defaultMime = msg.voice?.mime_type || msg.audio?.mime_type || 'audio/ogg';
    const dl = await downloadTelegramFile({ token, fileId, defaultMimeType: defaultMime, db });
    if (!dl.ok) {
      await sendTelegramMessage({
        token,
        chatId,
        text: `Não consegui baixar seu áudio: ${dl.error}`,
        replyToMessageId: msg.message_id,
        db,
      });
      return;
    }
    inlineMedia = { mimeType: dl.mimeType, base64Data: dl.base64Data };
    userPromptText = userPromptText || 'Ouça o áudio do morador e responda/execute a intenção no JSON.';
  } else if (msg.photo && msg.photo.length > 0) {
    const largest = msg.photo[msg.photo.length - 1];
    const dl = await downloadTelegramFile({
      token,
      fileId: largest.file_id,
      defaultMimeType: 'image/jpeg',
      db,
    });
    if (!dl.ok) {
      await sendTelegramMessage({
        token,
        chatId,
        text: `Não consegui baixar sua foto: ${dl.error}`,
        replyToMessageId: msg.message_id,
        db,
      });
      return;
    }
    inlineMedia = { mimeType: dl.mimeType, base64Data: dl.base64Data };
    userPromptText =
      userPromptText || 'Analise a imagem (comprovante, lista ou recado) e responda/execute no JSON.';
  }

  if (!userPromptText) return;

  const now = new Date();
  const [settings, residents, openTasks, pendingShoppingRows, historyRows] = await Promise.all([
    getOrInitHouseSettings(db),
    getActiveHouseholdResidents(db),
    listInaraTasksV2(db, { includeArchived: false }),
    db
      .prepare(
        `SELECT s.name, s.category, s.quantity, COALESCE(m.urgency, 'Normal') AS urgency
           FROM inara_shopping_items s
           LEFT JOIN inara_shopping_meta m ON m.item_id = s.id
          WHERE s.is_checked = 0
          LIMIT 40`
      )
      .all<{ name: string; category: string; quantity: string; urgency: string }>(),
    db
      .prepare(
        `SELECT role, content
           FROM inara_chat_history
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 8`
      )
      .bind(resident.userId)
      .all<{ role: 'user' | 'assistant'; content: string }>(),
  ]);

  const systemInstruction = buildInaraSystemPrompt({
    personaMode: settings.personaMode,
    sarcasmLevel: settings.sarcasmLevel,
    houseAddress: settings.houseAddress,
    houseRules: settings.houseRules,
    customPersonaNotes: settings.customPersonaNotes,
    senderName: resident.displayName,
    senderUserId: resident.userId,
    personalContext: resident.personalContext,
    foodRestrictions: resident.foodRestrictions,
    residentsList: residents.map((r) => ({ userId: r.id, displayName: r.display_name })),
    openTasks: openTasks
      .filter((t) => t.boardStatus !== 'done')
      .map((t) => ({
        seqId: t.seqId,
        title: t.title,
        boardStatus: t.boardStatus,
        assignedToName: t.assignedToName,
        dueDate: t.dueDate,
      })),
    pendingShopping: pendingShoppingRows.results ?? [],
    recentHistory: [...(historyRows.results ?? [])].reverse(),
    todayIso: getLogicalDate(now),
    nowHhmm: formatSaoPauloHhmm(now),
  });

  let replyText = '';
  let parsedActions: InaraBotAction[] = [];

  try {
    const aiRes = await executeTrackedGeminiCall({
      db,
      user: {
        id: resident.userId,
        aiEnabled: resident.aiEnabled,
        aiDailyLimit: resident.aiDailyLimit,
      },
      featureKey: 'inara_telegram',
      prompt: userPromptText,
      systemInstruction,
      tier: 'default',
      temperature: 0.4,
      structuredJson: true,
      inlineMedia,
      overrideEnv: env as unknown as Record<string, unknown>,
      now,
    });

    const parsed = parseInaraModelResponse(aiRes.text);
    replyText = parsed.reply;
    parsedActions = parsed.actions;

    if (parsed.parseError) {
      await writeInaraBotLog(db, {
        level: 'warning',
        category: 'parsing',
        message: 'Gemini retornou JSON malformado; fallback humano aplicado.',
        details: { userId: resident.userId },
      });
    }
  } catch (err) {
    const msgErr =
      err instanceof GeminiClientError
        ? err.message
        : 'Tive uma instabilidade momentânea na IA. Tente novamente em instantes.';
    await writeInaraBotLog(db, {
      level: 'error',
      category: 'ia',
      message: `Falha Gemini no Telegram: ${msgErr}`,
      details: { userId: resident.userId },
    });
    await sendTelegramMessage({
      token,
      chatId,
      text: msgErr,
      replyToMessageId: msg.message_id,
      db,
    });
    return;
  }

  // Execute each intent in isolated try/catch
  const extraNotes: string[] = [];
  const pendingConfirmations: Array<{ id: string; summaryText: string }> = [];

  for (const action of parsedActions) {
    try {
      const outcome = await executeActionIntent(
        db,
        resident,
        tgUserId,
        chatId,
        action
      );
      if (outcome.extraNote) extraNotes.push(outcome.extraNote);
      if (outcome.pendingConfirmation) pendingConfirmations.push(outcome.pendingConfirmation);
    } catch (err) {
      await writeInaraBotLog(db, {
        level: 'error',
        category: 'db',
        message: `Erro ao executar intent ${action.intent}: ${err instanceof Error ? err.message : 'erro'}`,
        details: { intent: action.intent },
      });
    }
  }

  // Save short history
  const histNow = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO inara_chat_history (id, user_id, channel, role, content, created_at)
         VALUES (?, ?, 'telegram', 'user', ?, ?)`
      )
      .bind(createId('ich'), resident.userId, userPromptText.slice(0, 1500), histNow),
    db
      .prepare(
        `INSERT INTO inara_chat_history (id, user_id, channel, role, content, created_at)
         VALUES (?, ?, 'telegram', 'assistant', ?, ?)`
      )
      .bind(
        createId('ich'),
        resident.userId,
        replyText.slice(0, 1500),
        new Date(Date.now() + 10).toISOString()
      ),
  ]);

  const combinedReply =
    extraNotes.length > 0 ? `${replyText}\n\n${extraNotes.join('\n')}` : replyText;

  await sendTelegramMessage({
    token,
    chatId,
    text: combinedReply,
    replyToMessageId: msg.message_id,
    db,
  });

  for (const pending of pendingConfirmations) {
    await sendTelegramMessage({
      token,
      chatId,
      text: `Confirma esta ação?\n\n${pending.summaryText}`,
      replyMarkup: {
        inline_keyboard: [
          [
            { text: '✅ Confirmar', callback_data: `confirm:${pending.id}` },
            { text: '❌ Cancelar', callback_data: `cancel:${pending.id}` },
          ],
        ],
      },
      db,
    });
  }
}
