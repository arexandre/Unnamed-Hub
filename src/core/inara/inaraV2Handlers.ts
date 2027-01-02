import { NextResponse } from 'next/server';
import {
  ADMIN_ACCOUNT_RESTRICTED_CODE,
  ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
  canAccessInaraFullApi,
  canAccessInaraResidentApi,
} from '../auth/permissions';
import {
  isModuleAllowedForUser,
  MODULE_DISABLED_BY_ADMIN_CODE,
  MODULE_DISABLED_BY_ADMIN_MESSAGE,
} from '../auth/policies';
import { requireAuth, type RequireAuthResult } from '../auth/serverAuth';
import { loadHouseholdAvailability } from '../db/calendarService';
import { loadUserAllowedModules } from '../db/policiesService';
import { getLogicalDate } from '../time';
import { formatSaoPauloHhmm } from '../timeWindows';
import { fetchWeatherForCity } from '../avenca/weather';
import { getWorkerEnv } from '../db/d1';
import {
  loadAutoTaskRules,
  loadCachedTelegramBotMeta,
  loadHouseWeatherCity,
  materializeDueAutoTasks,
  saveCachedTelegramBotMeta,
} from './autoTasks';
import { computeHouseScore } from './houseScore';
import {
  createHouseExpense,
  createInaraTaskV2,
  createTelegramLinkCode,
  getLatestDailyJournal,
  getOrInitHouseSettings,
  listDailyJournals,
  listHouseExpensesAndSettlement,
  listInaraTasksV2,
  listResidentStats,
  listRoutines,
  listShortcuts,
  updateHouseSettings,
  updateInaraTaskV2,
  upsertShortcut,
  settlePendingHouseExpenses,
} from './inaraRepo';
import type { BoardStatus } from './roundRobin';
import { parseCurrencyToCents } from './settlement';
import { getTelegramMe } from './telegramClient';
import { buildTelegramDeepLink } from './telegramGuards';

export type InaraV2Mode = 'full' | 'resident';

export async function authorizeInaraV2(
  request: Request,
  mode: InaraV2Mode
): Promise<RequireAuthResult> {
  const auth = await requireAuth(request, { allowRestricted: mode === 'resident' });
  if (!auth.ok) return auth;

  if (auth.user.role === 'admin') {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
          code: ADMIN_ACCOUNT_RESTRICTED_CODE,
        },
        { status: 403 }
      ),
    };
  }

  const allowed =
    mode === 'resident'
      ? canAccessInaraResidentApi(auth.user)
      : canAccessInaraFullApi(auth.user);

  if (!allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Acesso não autorizado ao módulo da casa.' },
        { status: 403 }
      ),
    };
  }

  if (mode === 'full') {
    const allowedModules = await loadUserAllowedModules(auth.db, auth.user.id);
    if (!isModuleAllowedForUser(allowedModules, 'inara')) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            ok: false,
            error: MODULE_DISABLED_BY_ADMIN_MESSAGE,
            code: MODULE_DISABLED_BY_ADMIN_CODE,
          },
          { status: 403 }
        ),
      };
    }
  }

  return auth;
}

export async function handleInaraV2OverviewGet(
  request: Request,
  mode: InaraV2Mode
) {
  const auth = await authorizeInaraV2(request, mode);
  if (!auth.ok) return auth.response;

  const now = new Date();
  const todayIso = getLogicalDate(now);
  const nowHhmm = formatSaoPauloHhmm(now);

  const weatherCity = await loadHouseWeatherCity(auth.db);
  const weather = await fetchWeatherForCity({ city: weatherCity }).catch(() => null);
  const rainPct = weather?.precipitationProbabilityPct ?? 0;

  // Safe idempotent lazy materialization of today's due auto-tasks
  await materializeDueAutoTasks(auth.db, todayIso, {
    actorUserId: auth.user.id,
    rainProbabilityPct: rainPct,
  }).catch(() => null);

  const [
    tasks,
    shoppingRows,
    notesRows,
    expenseData,
    houseSettings,
    residentStats,
    shortcuts,
    routines,
    dailyJournal,
    dailyJournals,
    householdAvailability,
    autoTaskRules,
    botMeta,
    recurringBillsRes,
    pendingHouseholdTxRes,
  ] = await Promise.all([
    listInaraTasksV2(auth.db, { includeArchived: false }),
    auth.db
      .prepare(
        `SELECT s.*, COALESCE(m.urgency, 'Normal') AS urgency,
                COALESCE(m.estimated_price_cents, 0) AS estimated_price_cents,
                COALESCE(m.notes, '') AS meta_notes,
                m.deadline_date
           FROM inara_shopping_items s
           LEFT JOIN inara_shopping_meta m ON m.item_id = s.id
          ORDER BY s.is_checked ASC,
            CASE COALESCE(m.urgency, 'Normal') WHEN 'Alta' THEN 0 WHEN 'Normal' THEN 1 ELSE 2 END,
            s.category ASC, s.updated_at DESC
          LIMIT 250`
      )
      .all<{
        id: string;
        name: string;
        category: string;
        quantity: string;
        is_checked: number;
        is_recurring: number;
        urgency: 'Alta' | 'Normal' | 'Baixa';
        estimated_price_cents: number;
        meta_notes: string;
        deadline_date: string | null;
        updated_at: string;
      }>(),
    auth.db
      .prepare(
        `SELECT n.id, n.title, n.body, n.pinned, n.author_user_id,
                u.display_name AS author_name, n.created_at, n.updated_at
           FROM inara_notes n
           LEFT JOIN users u ON u.id = n.author_user_id
          WHERE n.deleted_at IS NULL
          ORDER BY n.pinned DESC, n.updated_at DESC
          LIMIT 100`
      )
      .all<{
        id: string;
        title: string;
        body: string;
        pinned: number;
        author_user_id: string;
        author_name: string | null;
        created_at: string;
        updated_at: string;
      }>(),
    listHouseExpensesAndSettlement(auth.db),
    getOrInitHouseSettings(auth.db),
    listResidentStats(auth.db),
    listShortcuts(auth.db),
    listRoutines(auth.db),
    getLatestDailyJournal(auth.db),
    listDailyJournals(auth.db, 14),
    loadHouseholdAvailability(auth.db, todayIso, nowHhmm).catch(() => []),
    loadAutoTaskRules(auth.db),
    loadCachedTelegramBotMeta(auth.db),
    mode === 'full'
      ? auth.db
          .prepare(
            `SELECT id, title, category, amount_cents, due_day, split_count
               FROM finance_recurring_bills
              WHERE user_id = ? AND is_household = 1 AND is_active = 1
              ORDER BY due_day ASC
              LIMIT 20`
          )
          .bind(auth.user.id)
          .all<{
            id: string;
            title: string;
            category: string;
            amount_cents: number;
            due_day: number;
            split_count: number;
          }>()
          .catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    mode === 'full'
      ? auth.db
          .prepare(
            `SELECT id, title, category, amount_cents, tx_date, status
               FROM finance_transactions
              WHERE user_id = ? AND is_household = 1 AND deleted_at IS NULL AND status = 'pending'
              ORDER BY tx_date ASC
              LIMIT 15`
          )
          .bind(auth.user.id)
          .all<{
            id: string;
            title: string;
            category: string;
            amount_cents: number;
            tx_date: string;
            status: string;
          }>()
          .catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
  ]);

  const mappedShopping = (shoppingRows.results ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    quantity: r.quantity ?? '',
    isChecked: r.is_checked === 1,
    isRecurring: r.is_recurring === 1,
    urgency: r.urgency ?? 'Normal',
    estimatedPriceCents: Number(r.estimated_price_cents ?? 0),
    notes: r.meta_notes ?? '',
    deadlineDate: r.deadline_date ?? null,
    updatedAt: r.updated_at,
  }));

  const houseScore = computeHouseScore({
    todayIso,
    tasks: tasks.map((t) => ({ boardStatus: t.boardStatus, dueDate: t.dueDate })),
    autoTaskRules,
    shopping: mappedShopping.map((s) => ({
      isChecked: s.isChecked,
      urgency: s.urgency,
    })),
    totalPendingExpensesCents: expenseData.settlement.totalPendingCents,
    pendingExpensesCount: expenseData.expenses.filter((e) => e.status === 'pending').length,
  });

  return NextResponse.json({
    ok: true,
    currentUser: {
      id: auth.user.id,
      displayName: auth.user.displayName,
      role: auth.user.role,
    },
    tasks,
    shopping: mappedShopping,
    notes: (notesRows.results ?? []).map((n) => ({
      id: n.id,
      title: n.title ?? '',
      body: n.body,
      pinned: n.pinned === 1,
      authorUserId: n.author_user_id,
      authorName: n.author_name ?? 'Casa',
      createdAt: n.created_at,
      updatedAt: n.updated_at,
    })),
    expenses: expenseData.expenses,
    settlement: expenseData.settlement,
    houseSettings,
    residentStats,
    shortcuts,
    routines,
    dailyJournal,
    dailyJournals,
    houseScore,
    weatherCity,
    weather,
    autoTaskRules,
    telegramBotUsername: botMeta?.username ?? null,
    householdBills: {
      recurring: (recurringBillsRes.results ?? []).map((b) => ({
        id: b.id,
        title: b.title,
        category: b.category,
        amountCents: Number(b.amount_cents ?? 0),
        dueDay: Number(b.due_day ?? 1),
        splitCount: Number(b.split_count ?? 1),
      })),
      pendingTransactions: (pendingHouseholdTxRes.results ?? []).map((tx) => ({
        id: tx.id,
        title: tx.title,
        category: tx.category,
        amountCents: Number(tx.amount_cents ?? 0),
        txDate: tx.tx_date,
        status: tx.status,
      })),
    },
    householdAvailability: householdAvailability.map((a) => ({
      userId: a.userId,
      displayName: a.displayName,
      status: a.availability.status,
      label: a.availability.label,
    })),
  });
}

export async function handleInaraV2TaskPost(request: Request, mode: InaraV2Mode) {
  const auth = await authorizeInaraV2(request, mode);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.title !== 'string' || !body.title.trim()) {
    return NextResponse.json({ ok: false, error: 'Título obrigatório.' }, { status: 400 });
  }

  const task = await createInaraTaskV2(auth.db, auth.user.id, {
    title: body.title,
    description: typeof body.description === 'string' ? body.description : '',
    area: typeof body.area === 'string' ? body.area : 'geral',
    boardStatus:
      typeof body.boardStatus === 'string'
        ? (body.boardStatus as BoardStatus)
        : 'todo',
    priority:
      body.priority === 'high' || body.priority === 'low' ? body.priority : 'normal',
    weight: typeof body.weight === 'number' ? body.weight : 2,
    dueDate: typeof body.dueDate === 'string' && body.dueDate ? body.dueDate : null,
    dueTime: typeof body.dueTime === 'string' && body.dueTime ? body.dueTime : null,
    emoji: typeof body.emoji === 'string' ? body.emoji : '',
    assignedToUserId:
      typeof body.assignedToUserId === 'string' && body.assignedToUserId
        ? body.assignedToUserId
        : null,
    autoAssignFair: body.autoAssignFair === true,
  });

  return NextResponse.json({ ok: true, task }, { status: 201 });
}

export async function handleInaraV2TaskPatch(
  request: Request,
  taskId: string,
  mode: InaraV2Mode
) {
  const auth = await authorizeInaraV2(request, mode);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const res = await updateInaraTaskV2(auth.db, auth.user.id, taskId, {
    title: typeof body.title === 'string' ? body.title : undefined,
    description: typeof body.description === 'string' ? body.description : undefined,
    area: typeof body.area === 'string' ? body.area : undefined,
    boardStatus:
      typeof body.boardStatus === 'string'
        ? (body.boardStatus as BoardStatus)
        : undefined,
    priority:
      body.priority === 'high' || body.priority === 'normal' || body.priority === 'low'
        ? body.priority
        : undefined,
    weight: typeof body.weight === 'number' ? body.weight : undefined,
    dueDate: body.dueDate === null || typeof body.dueDate === 'string' ? body.dueDate : undefined,
    dueTime: body.dueTime === null || typeof body.dueTime === 'string' ? body.dueTime : undefined,
    emoji: typeof body.emoji === 'string' ? body.emoji : undefined,
    isArchived: typeof body.isArchived === 'boolean' ? body.isArchived : undefined,
    assignedToUserId:
      body.assignedToUserId === null || typeof body.assignedToUserId === 'string'
        ? body.assignedToUserId
        : undefined,
    reassignFair: body.reassignFair === true,
    expectedVersion:
      typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
  });

  if (!res.ok) {
    return NextResponse.json({ ok: false, error: res.error }, { status: res.status });
  }
  return NextResponse.json({ ok: true, task: res.task });
}

export async function handleInaraTelegramLinkPost(
  request: Request,
  mode: InaraV2Mode
) {
  const auth = await authorizeInaraV2(request, mode);
  if (!auth.ok) return auth.response;

  const link = await createTelegramLinkCode(auth.db, auth.user.id);
  let botUsername = (await loadCachedTelegramBotMeta(auth.db))?.username ?? null;

  if (!botUsername) {
    const env = await getWorkerEnv();
    const botToken =
      typeof env.TELEGRAM_BOT_TOKEN === 'string' && env.TELEGRAM_BOT_TOKEN.trim()
        ? env.TELEGRAM_BOT_TOKEN.trim()
        : process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (botToken) {
      const me = await getTelegramMe({ token: botToken, db: auth.db }).catch(() => null);
      if (me?.ok && me.bot.username) {
        botUsername = me.bot.username;
        await saveCachedTelegramBotMeta(
          auth.db,
          { username: me.bot.username, firstName: me.bot.firstName || 'Inara' },
          auth.user.id
        ).catch(() => null);
      }
    }
  }

  const deepLink = buildTelegramDeepLink(botUsername, link.code);
  return NextResponse.json({ ok: true, ...link, botUsername, deepLink });
}

export {
  createHouseExpense,
  parseCurrencyToCents,
  settlePendingHouseExpenses,
  updateHouseSettings,
  upsertShortcut,
};
