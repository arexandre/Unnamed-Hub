import { createId } from '../id';
import {
  executeTrackedGeminiCall,
  GeminiClientError,
  type GeminiInlineMedia,
} from '../ai/geminiClient';
import type { D1Database, WorkerEnv } from '../db/d1';
import { getLogicalDate } from '../time';
import { formatSaoPauloHhmm } from '../timeWindows';
import { writeInaraBotLog } from './botLogs';
import {
  createInaraTaskV2,
  getActiveHouseholdResidents,
  getOrInitHouseSettings,
  listHouseExpensesAndSettlement,
  listInaraTasksV2,
  pickFairAssigneeForTask,
  updateInaraTaskV2,
} from './inaraRepo';
import type { PantryLocation } from './pantryEngine';
import { normalizePantryName } from './pantryEngine';
import {
  addItemsToShoppingNoDuplicate,
  createPantryItem,
  listPantryItems,
  updatePantryItem,
} from './pantryRecipesRepo';
import {
  buildInaraSystemPrompt,
  parseInaraModelResponse,
  type InaraBotAction,
} from './personaPrompt';
import { formatCentsToBrl, parseCurrencyToCents } from './settlement';

export interface UnifiedChatResident {
  userId: string;
  displayName: string;
  aiEnabled: boolean;
  aiDailyLimit: number;
  personalContext: string;
  foodRestrictions: string;
}

export async function formatShoppingListMessage(db: D1Database): Promise<string> {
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

export async function formatTasksListMessage(db: D1Database): Promise<string> {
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

export async function formatBalanceMessage(db: D1Database): Promise<string> {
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

async function formatPantryListMessage(
  db: D1Database,
  params: Record<string, unknown>
): Promise<string> {
  const items = await listPantryItems(db);
  const loc = typeof params.location === 'string' ? params.location : '';
  const filter = typeof params.filter === 'string' ? params.filter : 'all';

  let filtered = loc ? items.filter((i) => i.location === loc) : items;
  if (filter === 'expiring') {
    filtered = filtered.filter((i) => i.status === 'expired' || i.status === 'expiring_soon');
  } else if (filter === 'low_stock') {
    filtered = filtered.filter((i) => i.status === 'low_stock' || i.quantity <= i.minQuantity);
  }

  if (filtered.length === 0) {
    return '🥫 Nenhum item encontrado na despensa com esse filtro.';
  }

  const lines = filtered.slice(0, 25).map((i) => {
    const badge =
      i.status === 'expired'
        ? '🔴 VENCIDO'
        : i.status === 'expiring_soon'
          ? `🟡 vence em ${i.daysUntilExpiry}d`
          : i.status === 'low_stock'
            ? '🟠 estoque baixo'
            : '🟢 ok';
    return `• ${i.name}: ${i.quantity} ${i.unit} (${i.location}) — ${badge}`;
  });

  return `🥫 Despensa (${filtered.length}):\n\n${lines.join('\n')}`;
}

export async function executeInaraActionIntent(
  db: D1Database,
  resident: { userId: string; displayName: string },
  telegramUserId: string,
  chatId: string,
  action: InaraBotAction
): Promise<{
  extraNote?: string;
  pendingConfirmation?: { id: string; intent: string; summaryText: string };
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
        priority: p.priority === 'high' || p.priority === 'low' ? p.priority : 'normal',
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

      return { pendingConfirmation: { id: actionId, intent: 'task_delete', summaryText } };
    }

    case 'task_list': {
      return { extraNote: await formatTasksListMessage(db) };
    }

    case 'shopping_list': {
      return { extraNote: await formatShoppingListMessage(db) };
    }

    case 'shopping_add': {
      const items = Array.isArray(p.items) ? p.items : [];
      const toAdd = items
        .filter((raw): raw is Record<string, unknown> => Boolean(raw && typeof raw === 'object'))
        .map((item) => ({
          name: String(item.name ?? '').trim(),
          category: String(item.category ?? 'mercado'),
          quantity: String(item.quantity ?? ''),
          urgency: (['Alta', 'Normal', 'Baixa'].includes(String(item.urgency ?? ''))
            ? String(item.urgency)
            : 'Normal') as 'Alta' | 'Normal' | 'Baixa',
        }))
        .filter((i) => i.name.length > 0);

      const res = await addItemsToShoppingNoDuplicate(db, resident.userId, toAdd);
      return res.addedNames.length > 0
        ? { extraNote: `🛒 ${res.addedNames.length} item(ns) adicionado(s) à lista.` }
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

    case 'pantry_list': {
      return { extraNote: await formatPantryListMessage(db, p) };
    }

    case 'pantry_add': {
      const name = String(p.name ?? '').trim();
      if (!name) return {};
      const created = await createPantryItem(db, resident.userId, {
        name,
        quantity: typeof p.quantity === 'number' ? p.quantity : 1,
        unit: typeof p.unit === 'string' ? p.unit : 'un',
        location: (typeof p.location === 'string' ? p.location : 'armario') as PantryLocation,
        expiresAt: typeof p.expiresAt === 'string' ? p.expiresAt : null,
        minQuantity: typeof p.minQuantity === 'number' ? p.minQuantity : 0,
      });
      return {
        extraNote: `🥫 ${created.name} (${created.quantity} ${created.unit}) adicionado à despensa.`,
      };
    }

    case 'pantry_update': {
      const name = String(p.name ?? '').trim();
      if (!name) return {};
      const norm = normalizePantryName(name);
      const items = await listPantryItems(db);
      const match = items.find((i) => {
        const iNorm = normalizePantryName(i.name);
        return iNorm === norm || iNorm.includes(norm) || norm.includes(iNorm);
      });
      if (!match) return {};

      const todayIso = getLogicalDate(new Date());
      const updated = await updatePantryItem(db, resident.userId, match.id, {
        deltaQty: typeof p.deltaQty === 'number' ? p.deltaQty : undefined,
        quantity: typeof p.quantity === 'number' ? p.quantity : undefined,
        openedAt: p.openedToday === true ? todayIso : undefined,
        openShelfLifeDays:
          typeof p.openShelfLifeDays === 'number' ? p.openShelfLifeDays : undefined,
      });
      if (!updated) return {};
      return {
        extraNote: `🥫 ${updated.name} atualizado: ${updated.quantity} ${updated.unit}${updated.isOpened ? ' (aberto)' : ''}.`,
      };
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
          String(p.title ?? 'Recado').slice(0, 100),
          body.slice(0, 2000),
          p.pinned ? 1 : 0,
          resident.userId,
          nowIso,
          nowIso
        )
        .run();
      return { extraNote: '📌 Aviso publicado no Jornal da Casa.' };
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

      return { pendingConfirmation: { id: actionId, intent: 'expense_create', summaryText } };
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

export async function runUnifiedInaraChatTurn(input: {
  env: WorkerEnv;
  db: D1Database;
  resident: UnifiedChatResident;
  channel: 'telegram' | 'web';
  promptText: string;
  inlineMedia?: GeminiInlineMedia;
  telegramUserId?: string;
  chatId?: string;
}): Promise<{
  ok: true;
  replyText: string;
  extraNotes: string[];
  fullReply: string;
  pendingConfirmations: Array<{ id: string; intent: string; summaryText: string }>;
} | { ok: false; error: string }> {
  const now = new Date();
  const [settings, residents, openTasks, pendingShoppingRows, historyRows] = await Promise.all([
    getOrInitHouseSettings(input.db),
    getActiveHouseholdResidents(input.db),
    listInaraTasksV2(input.db, { includeArchived: false }),
    input.db
      .prepare(
        `SELECT s.name, s.category, s.quantity, COALESCE(m.urgency, 'Normal') AS urgency
           FROM inara_shopping_items s
           LEFT JOIN inara_shopping_meta m ON m.item_id = s.id
          WHERE s.is_checked = 0
          LIMIT 40`
      )
      .all<{ name: string; category: string; quantity: string; urgency: string }>(),
    input.db
      .prepare(
        `SELECT role, content
           FROM inara_chat_history
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 8`
      )
      .bind(input.resident.userId)
      .all<{ role: 'user' | 'assistant'; content: string }>(),
  ]);

  const systemInstruction = buildInaraSystemPrompt({
    personaMode: settings.personaMode,
    sarcasmLevel: settings.sarcasmLevel,
    houseAddress: settings.houseAddress,
    houseRules: settings.houseRules,
    customPersonaNotes: settings.customPersonaNotes,
    senderName: input.resident.displayName,
    senderUserId: input.resident.userId,
    personalContext: input.resident.personalContext,
    foodRestrictions: input.resident.foodRestrictions,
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
      db: input.db,
      user: {
        id: input.resident.userId,
        aiEnabled: input.resident.aiEnabled,
        aiDailyLimit: input.resident.aiDailyLimit,
      },
      featureKey: 'inara_telegram',
      prompt: input.promptText,
      systemInstruction,
      tier: 'default',
      temperature: 0.4,
      structuredJson: true,
      inlineMedia: input.inlineMedia,
      timeoutMs: input.channel === 'telegram' ? 9_000 : 18_000,
      overrideEnv: input.env as unknown as Record<string, unknown>,
      now,
    });

    const parsed = parseInaraModelResponse(aiRes.text);
    replyText = parsed.reply;
    parsedActions = parsed.actions;

    if (parsed.parseError) {
      await writeInaraBotLog(input.db, {
        level: 'warning',
        category: 'parsing',
        message: 'Gemini retornou JSON malformado; fallback humano aplicado.',
        details: { userId: input.resident.userId, channel: input.channel },
      });
    }
  } catch (err) {
    const msgErr =
      err instanceof GeminiClientError
        ? err.message
        : 'Tive uma instabilidade momentânea na IA. Tente novamente em instantes.';
    await writeInaraBotLog(input.db, {
      level: 'error',
      category: 'ia',
      message: `Falha Gemini (${input.channel}): ${msgErr}`,
      details: { userId: input.resident.userId },
    });
    return { ok: false, error: msgErr };
  }

  const extraNotes: string[] = [];
  const pendingConfirmations: Array<{ id: string; intent: string; summaryText: string }> = [];
  const tgUid = input.telegramUserId || `web:${input.resident.userId}`;
  const cid = input.chatId || `web:${input.resident.userId}`;

  for (const action of parsedActions) {
    try {
      const outcome = await executeInaraActionIntent(
        input.db,
        input.resident,
        tgUid,
        cid,
        action
      );
      if (outcome.extraNote) extraNotes.push(outcome.extraNote);
      if (outcome.pendingConfirmation) pendingConfirmations.push(outcome.pendingConfirmation);
    } catch (err) {
      await writeInaraBotLog(input.db, {
        level: 'error',
        category: 'db',
        message: `Erro ao executar intent ${action.intent}: ${err instanceof Error ? err.message : 'erro'}`,
        details: { intent: action.intent, channel: input.channel },
      });
    }
  }

  const fullReply =
    extraNotes.length > 0 ? `${replyText}\n\n${extraNotes.join('\n')}` : replyText;

  const histNow = new Date().toISOString();
  await input.db.batch([
    input.db
      .prepare(
        `INSERT INTO inara_chat_history (id, user_id, channel, role, content, created_at)
         VALUES (?, ?, ?, 'user', ?, ?)`
      )
      .bind(createId('ich'), input.resident.userId, input.channel, input.promptText.slice(0, 1500), histNow),
    input.db
      .prepare(
        `INSERT INTO inara_chat_history (id, user_id, channel, role, content, created_at)
         VALUES (?, ?, ?, 'assistant', ?, ?)`
      )
      .bind(
        createId('ich'),
        input.resident.userId,
        input.channel,
        fullReply.slice(0, 1500),
        new Date(Date.now() + 10).toISOString()
      ),
  ]);

  return {
    ok: true,
    replyText,
    extraNotes,
    fullReply,
    pendingConfirmations,
  };
}
