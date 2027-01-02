import { createId } from '../id';
import type { D1Database } from '../db/d1';
import { loadHouseholdAvailability } from '../db/calendarService';
import { getLogicalDate } from '../time';
import { formatSaoPauloHhmm } from '../timeWindows';
import type { InaraPersonaMode } from './personaPrompt';
import { selectFairResident, type BoardStatus } from './roundRobin';
import {
  computeHouseSettlement,
  type HouseExpenseStatus,
  type HouseExpenseType,
  type HouseSettlementPlan,
} from './settlement';

export interface InaraHouseSettingsDto {
  id: string;
  personaMode: InaraPersonaMode;
  sarcasmLevel: number;
  idleTimeMin: number;
  houseAddress: string;
  houseRules: string;
  customPersonaNotes: string;
  telegramGroupChatId: string | null;
  updatedAt: string;
}

export interface InaraResidentStatsDto {
  userId: string;
  displayName: string;
  role: string;
  xpTotal: number;
  level: number;
  telegramLinked: boolean;
  telegramUsername: string;
  personalContext: string;
  foodRestrictions: string;
}

export interface InaraShortcutDto {
  id: string;
  command: string;
  title: string;
  responseText: string;
  isActive: boolean;
  updatedAt: string;
}

export interface InaraHouseExpenseDto {
  id: string;
  description: string;
  amountCents: number;
  expenseType: HouseExpenseType;
  paidByUserId: string;
  paidByName: string;
  beneficiaryUserId: string | null;
  beneficiaryName: string | null;
  category: string;
  expenseDate: string;
  status: HouseExpenseStatus;
  settledAt: string | null;
  settlementBatchId: string | null;
  notes: string;
  createdAt: string;
}

export interface InaraRoutineDto {
  id: string;
  routineKey: string;
  name: string;
  scheduleHhmm: string | null;
  daysOfWeek: number[];
  isActive: boolean;
  lastRunDate: string | null;
  lastRunAt: string | null;
  updatedAt: string;
}

export interface InaraDailyJournalDto {
  id: string;
  journalDate: string;
  content: string;
  weatherSummary: string;
  createdAt: string;
}

export interface InaraTaskV2Dto {
  id: string;
  seqId: number;
  title: string;
  description: string;
  area: string;
  boardStatus: BoardStatus;
  priority: 'low' | 'normal' | 'high';
  weight: number;
  xpReward: number;
  xpAwardedUserId: string | null;
  dueDate: string | null;
  dueTime: string | null;
  emoji: string;
  isArchived: boolean;
  version: number;
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly';
  assignedToUserId: string | null;
  assignedToName: string | null;
  createdByUserId: string;
  completedByUserId: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function mapBoardToLegacyStatus(board: BoardStatus): 'todo' | 'doing' | 'done' {
  if (board === 'in_progress') return 'doing';
  if (board === 'done') return 'done';
  return 'todo';
}

export function mapLegacyToBoardStatus(status: string): BoardStatus {
  if (status === 'doing') return 'in_progress';
  if (status === 'done') return 'done';
  return 'todo';
}

export function computeLevelFromXp(xp: number): number {
  const safe = Math.max(0, Math.floor(xp));
  return Math.floor(safe / 100) + 1;
}

export async function nextInaraTaskSeqId(db: D1Database): Promise<number> {
  const row = await db
    .prepare(
      `INSERT INTO inara_counters (key, current_value)
       VALUES ('task_seq', 1)
       ON CONFLICT(key) DO UPDATE SET current_value = current_value + 1
       RETURNING current_value`
    )
    .first<{ current_value: number }>();

  return Number(row?.current_value ?? 1);
}

export async function backfillMissingTaskMeta(db: D1Database): Promise<void> {
  const missing = await db
    .prepare(
      `SELECT t.id, t.status, t.completed_by_user_id, t.updated_at
         FROM inara_tasks t
         LEFT JOIN inara_task_meta m ON m.task_id = t.id
        WHERE m.task_id IS NULL
        ORDER BY t.created_at ASC
        LIMIT 100`
    )
    .all<{
      id: string;
      status: string;
      completed_by_user_id: string | null;
      updated_at: string;
    }>();

  for (const row of missing.results ?? []) {
    const seqId = await nextInaraTaskSeqId(db);
    const board = mapLegacyToBoardStatus(row.status);
    await db
      .prepare(
        `INSERT OR IGNORE INTO inara_task_meta
           (task_id, seq_id, board_status, weight, xp_reward, xp_awarded_user_id, due_time, emoji, is_archived, version, updated_at)
         VALUES (?, ?, ?, 2, 10, ?, NULL, '', 0, 1, ?)`
      )
      .bind(
        row.id,
        seqId,
        board,
        board === 'done' ? row.completed_by_user_id : null,
        row.updated_at || new Date().toISOString()
      )
      .run();
  }
}

export async function listInaraTasksV2(
  db: D1Database,
  options?: { includeArchived?: boolean }
): Promise<InaraTaskV2Dto[]> {
  await backfillMissingTaskMeta(db);

  const archivedFilter = options?.includeArchived ? '' : 'AND COALESCE(m.is_archived, 0) = 0';
  const rows = await db
    .prepare(
      `SELECT t.id, t.title, t.description, t.area, t.status, t.priority, t.due_date,
              t.recurrence, t.assigned_to_user_id, u.display_name AS assigned_to_name,
              t.created_by_user_id, t.completed_by_user_id, t.completed_at,
              t.created_at, t.updated_at,
              m.seq_id, m.board_status, m.weight, m.xp_reward, m.xp_awarded_user_id,
              m.due_time, m.emoji, m.is_archived, m.version
         FROM inara_tasks t
         JOIN inara_task_meta m ON m.task_id = t.id
         LEFT JOIN users u ON u.id = t.assigned_to_user_id
        WHERE t.deleted_at IS NULL
          ${archivedFilter}
        ORDER BY
          CASE m.board_status
            WHEN 'in_progress' THEN 0
            WHEN 'todo' THEN 1
            WHEN 'backlog' THEN 2
            ELSE 3
          END,
          CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END,
          t.due_date ASC,
          m.seq_id DESC
        LIMIT 300`
    )
    .all<{
      id: string;
      seq_id: number;
      title: string;
      description: string;
      area: string;
      status: string;
      board_status: BoardStatus;
      priority: 'low' | 'normal' | 'high';
      weight: number;
      xp_reward: number;
      xp_awarded_user_id: string | null;
      due_date: string | null;
      due_time: string | null;
      emoji: string;
      is_archived: number;
      version: number;
      recurrence: 'none' | 'daily' | 'weekly' | 'monthly';
      assigned_to_user_id: string | null;
      assigned_to_name: string | null;
      created_by_user_id: string;
      completed_by_user_id: string | null;
      completed_at: string | null;
      created_at: string;
      updated_at: string;
    }>();

  return (rows.results ?? []).map((r) => ({
    id: r.id,
    seqId: Number(r.seq_id),
    title: r.title,
    description: r.description ?? '',
    area: r.area ?? 'geral',
    boardStatus: r.board_status ?? mapLegacyToBoardStatus(r.status),
    priority: r.priority ?? 'normal',
    weight: Number(r.weight ?? 2),
    xpReward: Number(r.xp_reward ?? 10),
    xpAwardedUserId: r.xp_awarded_user_id ?? null,
    dueDate: r.due_date ?? null,
    dueTime: r.due_time ?? null,
    emoji: r.emoji ?? '',
    isArchived: r.is_archived === 1,
    version: Number(r.version ?? 1),
    recurrence: r.recurrence ?? 'none',
    assignedToUserId: r.assigned_to_user_id ?? null,
    assignedToName: r.assigned_to_name ?? null,
    createdByUserId: r.created_by_user_id,
    completedByUserId: r.completed_by_user_id ?? null,
    completedAt: r.completed_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function getActiveHouseholdResidents(db: D1Database) {
  const rows = await db
    .prepare(
      `SELECT u.id, u.display_name, u.role
         FROM users u
         LEFT JOIN auth_users au ON au.id = u.id
        WHERE u.in_household = 1
          AND u.role != 'admin'
          AND (au.id IS NULL OR au.is_active = 1)
        ORDER BY u.display_name ASC`
    )
    .all<{ id: string; display_name: string; role: string }>();

  return rows.results ?? [];
}

export async function pickFairAssigneeForTask(
  db: D1Database,
  candidateTitle: string,
  now: Date = new Date()
): Promise<{ userId: string; displayName: string } | null> {
  const [residents, tasks, availability] = await Promise.all([
    getActiveHouseholdResidents(db),
    listInaraTasksV2(db, { includeArchived: true }),
    loadHouseholdAvailability(db, getLogicalDate(now), formatSaoPauloHhmm(now)).catch(() => []),
  ]);

  if (residents.length === 0) return null;

  const availMap = new Map(availability.map((a) => [a.userId, a.availability.status]));
  const result = selectFairResident({
    residents: residents.map((r) => ({
      userId: r.id,
      displayName: r.display_name,
      availabilityStatus: availMap.get(r.id),
    })),
    recentTasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      boardStatus: t.boardStatus,
      weight: t.weight,
      assignedToUserId: t.assignedToUserId,
      completedByUserId: t.completedByUserId,
      createdAt: t.createdAt,
      completedAt: t.completedAt,
    })),
    candidateTitle,
    now,
  });

  return result.selected
    ? { userId: result.selected.userId, displayName: result.selected.displayName }
    : null;
}

export async function createInaraTaskV2(
  db: D1Database,
  actorUserId: string,
  input: {
    title: string;
    description?: string;
    area?: string;
    boardStatus?: BoardStatus;
    priority?: 'low' | 'normal' | 'high';
    weight?: number;
    dueDate?: string | null;
    dueTime?: string | null;
    emoji?: string;
    recurrence?: 'none' | 'daily' | 'weekly' | 'monthly';
    assignedToUserId?: string | null;
    autoAssignFair?: boolean;
  }
): Promise<InaraTaskV2Dto> {
  const nowIso = new Date().toISOString();
  const id = createId('itk');
  const seqId = await nextInaraTaskSeqId(db);
  const weight = Math.max(1, Math.min(5, Math.round(Number(input.weight ?? 2))));
  const xpReward = weight * 5;
  const boardStatus: BoardStatus = input.boardStatus ?? 'todo';
  const legacyStatus = mapBoardToLegacyStatus(boardStatus);

  let assignedTo = input.assignedToUserId ?? null;
  if (!assignedTo && input.autoAssignFair) {
    const picked = await pickFairAssigneeForTask(db, input.title);
    assignedTo = picked?.userId ?? actorUserId;
  }

  await db.batch([
    db
      .prepare(
        `INSERT INTO inara_tasks
           (id, title, description, area, status, priority, due_date, recurrence, assigned_to_user_id, created_by_user_id, completed_by_user_id, completed_at, habit_event_id, deleted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?)`
      )
      .bind(
        id,
        input.title.trim().slice(0, 140),
        (input.description ?? '').trim().slice(0, 1000),
        input.area ?? 'geral',
        legacyStatus,
        input.priority ?? 'normal',
        input.dueDate ?? null,
        input.recurrence ?? 'none',
        assignedTo,
        actorUserId,
        nowIso,
        nowIso
      ),
    db
      .prepare(
        `INSERT INTO inara_task_meta
           (task_id, seq_id, board_status, weight, xp_reward, xp_awarded_user_id, due_time, emoji, is_archived, version, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 0, 1, ?)`
      )
      .bind(
        id,
        seqId,
        boardStatus,
        weight,
        xpReward,
        input.dueTime ?? null,
        (input.emoji ?? '').slice(0, 8),
        nowIso
      ),
  ]);

  const all = await listInaraTasksV2(db, { includeArchived: true });
  return all.find((t) => t.id === id)!;
}

export async function awardOrRevertTaskXp(
  db: D1Database,
  userId: string,
  deltaXp: number
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO inara_resident_stats (user_id, xp_total, updated_at)
       VALUES (?, MAX(0, ?), ?)
       ON CONFLICT(user_id) DO UPDATE SET
         xp_total = MAX(0, xp_total + ?),
         updated_at = ?`
    )
    .bind(userId, deltaXp, nowIso, deltaXp, nowIso)
    .run();
}

export async function updateInaraTaskV2(
  db: D1Database,
  actorUserId: string,
  taskId: string,
  patch: {
    title?: string;
    description?: string;
    area?: string;
    boardStatus?: BoardStatus;
    priority?: 'low' | 'normal' | 'high';
    weight?: number;
    dueDate?: string | null;
    dueTime?: string | null;
    emoji?: string;
    isArchived?: boolean;
    assignedToUserId?: string | null;
    reassignFair?: boolean;
    expectedVersion?: number;
  }
): Promise<{ ok: true; task: InaraTaskV2Dto } | { ok: false; status: number; error: string }> {
  await backfillMissingTaskMeta(db);

  const existing = (await listInaraTasksV2(db, { includeArchived: true })).find(
    (t) => t.id === taskId
  );
  if (!existing) {
    return { ok: false, status: 404, error: 'Tarefa não encontrada.' };
  }

  if (
    typeof patch.expectedVersion === 'number' &&
    patch.expectedVersion !== existing.version
  ) {
    return {
      ok: false,
      status: 409,
      error: 'Tarefa foi atualizada por outro morador. Recarregue e tente novamente.',
    };
  }

  const nowIso = new Date().toISOString();
  const nextBoard = patch.boardStatus ?? existing.boardStatus;
  const nextLegacyStatus = mapBoardToLegacyStatus(nextBoard);
  const nextWeight =
    patch.weight !== undefined
      ? Math.max(1, Math.min(5, Math.round(Number(patch.weight))))
      : existing.weight;
  const nextXpReward = nextWeight * 5;

  let nextAssigned =
    patch.assignedToUserId !== undefined ? patch.assignedToUserId : existing.assignedToUserId;
  if (patch.reassignFair) {
    const picked = await pickFairAssigneeForTask(db, patch.title ?? existing.title);
    if (picked) nextAssigned = picked.userId;
  }

  let nextAwardedUser = existing.xpAwardedUserId;
  let nextCompletedBy = existing.completedByUserId;
  let nextCompletedAt = existing.completedAt;

  if (nextBoard === 'done' && existing.boardStatus !== 'done') {
    nextCompletedBy = actorUserId;
    nextCompletedAt = nowIso;
    if (!nextAwardedUser) {
      await awardOrRevertTaskXp(db, actorUserId, nextXpReward);
      nextAwardedUser = actorUserId;
    }
  } else if (nextBoard !== 'done' && existing.boardStatus === 'done') {
    nextCompletedBy = null;
    nextCompletedAt = null;
    if (nextAwardedUser) {
      await awardOrRevertTaskXp(db, nextAwardedUser, -existing.xpReward);
      nextAwardedUser = null;
    }
  }

  const metaUpdate = await db
    .prepare(
      `UPDATE inara_task_meta
          SET board_status = ?,
              weight = ?,
              xp_reward = ?,
              xp_awarded_user_id = ?,
              due_time = ?,
              emoji = ?,
              is_archived = ?,
              version = version + 1,
              updated_at = ?
        WHERE task_id = ?
          AND version = ?`
    )
    .bind(
      nextBoard,
      nextWeight,
      nextXpReward,
      nextAwardedUser,
      patch.dueTime !== undefined ? patch.dueTime : existing.dueTime,
      patch.emoji !== undefined ? patch.emoji.slice(0, 8) : existing.emoji,
      patch.isArchived !== undefined ? (patch.isArchived ? 1 : 0) : existing.isArchived ? 1 : 0,
      nowIso,
      taskId,
      existing.version
    )
    .run();

  if (Number(metaUpdate.meta?.changes ?? 0) === 0) {
    return {
      ok: false,
      status: 409,
      error: 'Conflito de edição concorrente. Tente novamente.',
    };
  }

  await db
    .prepare(
      `UPDATE inara_tasks
          SET title = ?,
              description = ?,
              area = ?,
              status = ?,
              priority = ?,
              due_date = ?,
              assigned_to_user_id = ?,
              completed_by_user_id = ?,
              completed_at = ?,
              updated_at = ?
        WHERE id = ?`
    )
    .bind(
      (patch.title ?? existing.title).trim().slice(0, 140),
      (patch.description ?? existing.description).trim().slice(0, 1000),
      patch.area ?? existing.area,
      nextLegacyStatus,
      patch.priority ?? existing.priority,
      patch.dueDate !== undefined ? patch.dueDate : existing.dueDate,
      nextAssigned,
      nextCompletedBy,
      nextCompletedAt,
      nowIso,
      taskId
    )
    .run();

  const updated = (await listInaraTasksV2(db, { includeArchived: true })).find(
    (t) => t.id === taskId
  )!;
  return { ok: true, task: updated };
}

export async function getOrInitHouseSettings(
  db: D1Database
): Promise<InaraHouseSettingsDto> {
  const row = await db
    .prepare(`SELECT * FROM inara_house_settings WHERE id = 'default'`)
    .first<{
      id: string;
      persona_mode: InaraPersonaMode;
      sarcasm_level: number;
      idle_time_min: number;
      house_address: string;
      house_rules: string;
      custom_persona_notes: string;
      telegram_group_chat_id: string | null;
      updated_at: string;
    }>();

  if (row) {
    return {
      id: row.id,
      personaMode: row.persona_mode,
      sarcasmLevel: Number(row.sarcasm_level ?? 2),
      idleTimeMin: Number(row.idle_time_min ?? 180),
      houseAddress: row.house_address ?? '',
      houseRules: row.house_rules ?? '',
      customPersonaNotes: row.custom_persona_notes ?? '',
      telegramGroupChatId: row.telegram_group_chat_id ?? null,
      updatedAt: row.updated_at,
    };
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO inara_house_settings
         (id, persona_mode, sarcasm_level, idle_time_min, house_address, house_rules, custom_persona_notes, updated_at)
       VALUES ('default', 'sindica', 2, 180, '', '', '', ?)`
    )
    .bind(nowIso)
    .run();

  return {
    id: 'default',
    personaMode: 'sindica',
    sarcasmLevel: 2,
    idleTimeMin: 180,
    houseAddress: '',
    houseRules: '',
    customPersonaNotes: '',
    telegramGroupChatId: null,
    updatedAt: nowIso,
  };
}

export async function updateHouseSettings(
  db: D1Database,
  userId: string,
  patch: Partial<{
    personaMode: InaraPersonaMode;
    sarcasmLevel: number;
    idleTimeMin: number;
    houseAddress: string;
    houseRules: string;
    customPersonaNotes: string;
    telegramGroupChatId: string | null;
  }>
): Promise<InaraHouseSettingsDto> {
  const current = await getOrInitHouseSettings(db);
  const nowIso = new Date().toISOString();
  const nextPersona =
    patch.personaMode && ['acolhedora', 'sindica', 'relutante'].includes(patch.personaMode)
      ? patch.personaMode
      : current.personaMode;
  const nextSarcasm =
    patch.sarcasmLevel !== undefined
      ? Math.max(0, Math.min(3, Math.round(Number(patch.sarcasmLevel))))
      : current.sarcasmLevel;
  const nextIdle =
    patch.idleTimeMin !== undefined
      ? Math.max(30, Math.min(1440, Math.round(Number(patch.idleTimeMin))))
      : current.idleTimeMin;

  await db
    .prepare(
      `UPDATE inara_house_settings
          SET persona_mode = ?,
              sarcasm_level = ?,
              idle_time_min = ?,
              house_address = ?,
              house_rules = ?,
              custom_persona_notes = ?,
              telegram_group_chat_id = ?,
              updated_by_user_id = ?,
              updated_at = ?
        WHERE id = 'default'`
    )
    .bind(
      nextPersona,
      nextSarcasm,
      nextIdle,
      (patch.houseAddress ?? current.houseAddress).slice(0, 400),
      (patch.houseRules ?? current.houseRules).slice(0, 3000),
      (patch.customPersonaNotes ?? current.customPersonaNotes).slice(0, 1500),
      patch.telegramGroupChatId !== undefined
        ? patch.telegramGroupChatId
        : current.telegramGroupChatId,
      userId,
      nowIso
    )
    .run();

  return getOrInitHouseSettings(db);
}

export async function listResidentStats(db: D1Database): Promise<InaraResidentStatsDto[]> {
  const rows = await db
    .prepare(
      `SELECT u.id AS user_id, u.display_name, u.role,
              COALESCE(s.xp_total, 0) AS xp_total,
              s.telegram_user_id, COALESCE(s.telegram_username, '') AS telegram_username,
              COALESCE(s.personal_context, '') AS personal_context,
              COALESCE(s.food_restrictions, '') AS food_restrictions
         FROM users u
         LEFT JOIN auth_users au ON au.id = u.id
         LEFT JOIN inara_resident_stats s ON s.user_id = u.id
        WHERE u.in_household = 1
          AND u.role != 'admin'
          AND (au.id IS NULL OR au.is_active = 1)
        ORDER BY COALESCE(s.xp_total, 0) DESC, u.display_name ASC`
    )
    .all<{
      user_id: string;
      display_name: string;
      role: string;
      xp_total: number;
      telegram_user_id: string | null;
      telegram_username: string;
      personal_context: string;
      food_restrictions: string;
    }>();

  return (rows.results ?? []).map((r) => {
    const xpTotal = Number(r.xp_total ?? 0);
    return {
      userId: r.user_id,
      displayName: r.display_name,
      role: r.role,
      xpTotal,
      level: computeLevelFromXp(xpTotal),
      telegramLinked: Boolean(r.telegram_user_id),
      telegramUsername: r.telegram_username ?? '',
      personalContext: r.personal_context ?? '',
      foodRestrictions: r.food_restrictions ?? '',
    };
  });
}

export async function createTelegramLinkCode(
  db: D1Database,
  userId: string
): Promise<{ code: string; expiresAt: string }> {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[bytes[i] % alphabet.length];
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

  await db
    .prepare(
      `INSERT INTO inara_telegram_link_codes (code, user_id, expires_at, used_at, created_at)
       VALUES (?, ?, ?, NULL, ?)`
    )
    .bind(code, userId, expiresAt, now.toISOString())
    .run();

  return { code, expiresAt };
}

export async function redeemTelegramLinkCode(
  db: D1Database,
  rawCode: string,
  telegramUserId: string,
  telegramChatId: string,
  telegramUsername: string
): Promise<{ ok: true; userId: string; displayName: string } | { ok: false; error: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, error: 'Código inválido.' };

  const nowIso = new Date().toISOString();
  const row = await db
    .prepare(
      `SELECT c.code, c.user_id, c.expires_at, c.used_at, u.display_name
         FROM inara_telegram_link_codes c
         JOIN users u ON u.id = c.user_id
        WHERE c.code = ?`
    )
    .bind(code)
    .first<{
      code: string;
      user_id: string;
      expires_at: string;
      used_at: string | null;
      display_name: string;
    }>();

  if (!row) return { ok: false, error: 'Código não encontrado.' };
  if (row.used_at) return { ok: false, error: 'Este código já foi utilizado.' };
  if (row.expires_at <= nowIso) return { ok: false, error: 'Código expirado. Gere um novo no Hub.' };

  await db.batch([
    db
      .prepare(`UPDATE inara_telegram_link_codes SET used_at = ? WHERE code = ?`)
      .bind(nowIso, code),
    db
      .prepare(
        `UPDATE inara_resident_stats
            SET telegram_user_id = NULL, telegram_chat_id = NULL
          WHERE telegram_user_id = ? AND user_id != ?`
      )
      .bind(telegramUserId, row.user_id),
    db
      .prepare(
        `INSERT INTO inara_resident_stats
           (user_id, xp_total, telegram_user_id, telegram_chat_id, telegram_username, updated_at)
         VALUES (?, 0, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           telegram_user_id = excluded.telegram_user_id,
           telegram_chat_id = excluded.telegram_chat_id,
           telegram_username = excluded.telegram_username,
           updated_at = excluded.updated_at`
      )
      .bind(row.user_id, telegramUserId, telegramChatId, telegramUsername, nowIso),
  ]);

  return { ok: true, userId: row.user_id, displayName: row.display_name };
}

export async function listShortcuts(db: D1Database): Promise<InaraShortcutDto[]> {
  const rows = await db
    .prepare(`SELECT * FROM inara_shortcuts ORDER BY command ASC`)
    .all<{
      id: string;
      command: string;
      title: string;
      response_text: string;
      is_active: number;
      updated_at: string;
    }>();

  return (rows.results ?? []).map((r) => ({
    id: r.id,
    command: r.command,
    title: r.title,
    responseText: r.response_text,
    isActive: r.is_active === 1,
    updatedAt: r.updated_at,
  }));
}

export async function upsertShortcut(
  db: D1Database,
  userId: string,
  input: { id?: string; command: string; title: string; responseText: string; isActive?: boolean }
): Promise<InaraShortcutDto> {
  const rawCmd = input.command.trim().toLowerCase().replace(/\s+/g, '');
  const command = rawCmd.startsWith('!') ? rawCmd : `!${rawCmd}`;
  const nowIso = new Date().toISOString();
  const id = input.id?.trim() || createId('isc');

  await db
    .prepare(
      `INSERT INTO inara_shortcuts (id, command, title, response_text, is_active, updated_by_user_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(command) DO UPDATE SET
         title = excluded.title,
         response_text = excluded.response_text,
         is_active = excluded.is_active,
         updated_by_user_id = excluded.updated_by_user_id,
         updated_at = excluded.updated_at`
    )
    .bind(
      id,
      command,
      input.title.trim().slice(0, 80) || command,
      input.responseText.trim().slice(0, 2000),
      input.isActive === false ? 0 : 1,
      userId,
      nowIso
    )
    .run();

  const row = await db
    .prepare(`SELECT * FROM inara_shortcuts WHERE command = ?`)
    .bind(command)
    .first<{
      id: string;
      command: string;
      title: string;
      response_text: string;
      is_active: number;
      updated_at: string;
    }>();

  return {
    id: row!.id,
    command: row!.command,
    title: row!.title,
    responseText: row!.response_text,
    isActive: row!.is_active === 1,
    updatedAt: row!.updated_at,
  };
}

export async function listHouseExpensesAndSettlement(db: D1Database): Promise<{
  expenses: InaraHouseExpenseDto[];
  settlement: HouseSettlementPlan;
}> {
  const [residents, rows] = await Promise.all([
    getActiveHouseholdResidents(db),
    db
      .prepare(
        `SELECT e.*,
                up.display_name AS paid_by_name,
                ub.display_name AS beneficiary_name
           FROM inara_house_expenses e
           LEFT JOIN users up ON up.id = e.paid_by_user_id
           LEFT JOIN users ub ON ub.id = e.beneficiary_user_id
          WHERE e.deleted_at IS NULL
          ORDER BY
            CASE e.status WHEN 'pending' THEN 0 ELSE 1 END,
            e.expense_date DESC,
            e.created_at DESC
          LIMIT 200`
      )
      .all<{
        id: string;
        description: string;
        amount_cents: number;
        expense_type: HouseExpenseType;
        paid_by_user_id: string;
        paid_by_name: string | null;
        beneficiary_user_id: string | null;
        beneficiary_name: string | null;
        category: string;
        expense_date: string;
        status: HouseExpenseStatus;
        settled_at: string | null;
        settlement_batch_id: string | null;
        notes: string;
        created_at: string;
      }>(),
  ]);

  const expenses: InaraHouseExpenseDto[] = (rows.results ?? []).map((r) => ({
    id: r.id,
    description: r.description,
    amountCents: Number(r.amount_cents),
    expenseType: r.expense_type,
    paidByUserId: r.paid_by_user_id,
    paidByName: r.paid_by_name ?? r.paid_by_user_id,
    beneficiaryUserId: r.beneficiary_user_id ?? null,
    beneficiaryName: r.beneficiary_name ?? null,
    category: r.category ?? 'casa',
    expenseDate: r.expense_date,
    status: r.status,
    settledAt: r.settled_at ?? null,
    settlementBatchId: r.settlement_batch_id ?? null,
    notes: r.notes ?? '',
    createdAt: r.created_at,
  }));

  const settlement = computeHouseSettlement({
    members: residents.map((r) => ({ userId: r.id, displayName: r.display_name })),
    expenses,
  });

  return { expenses, settlement };
}

export async function createHouseExpense(
  db: D1Database,
  input: {
    description: string;
    amountCents: number;
    expenseType: HouseExpenseType;
    paidByUserId: string;
    beneficiaryUserId?: string | null;
    category?: string;
    expenseDate?: string;
    notes?: string;
    linkedFinanceTxId?: string | null;
  }
): Promise<string> {
  const id = createId('ihe');
  const nowIso = new Date().toISOString();
  const expenseDate = input.expenseDate || getLogicalDate(new Date());

  await db
    .prepare(
      `INSERT INTO inara_house_expenses
         (id, description, amount_cents, expense_type, paid_by_user_id, beneficiary_user_id, category, expense_date, status, linked_finance_tx_id, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
    )
    .bind(
      id,
      input.description.trim().slice(0, 160),
      Math.max(1, Math.round(input.amountCents)),
      input.expenseType,
      input.paidByUserId,
      input.expenseType === 'individual' ? (input.beneficiaryUserId || input.paidByUserId) : null,
      (input.category ?? 'casa').slice(0, 40),
      expenseDate,
      input.linkedFinanceTxId ?? null,
      (input.notes ?? '').slice(0, 400),
      nowIso
    )
    .run();

  return id;
}

export async function settlePendingHouseExpenses(
  db: D1Database
): Promise<{ settledCount: number; batchId: string }> {
  const batchId = createId('settle');
  const nowIso = new Date().toISOString();
  const res = await db
    .prepare(
      `UPDATE inara_house_expenses
          SET status = 'settled',
              settled_at = ?,
              settlement_batch_id = ?
        WHERE status = 'pending'
          AND deleted_at IS NULL`
    )
    .bind(nowIso, batchId)
    .run();

  return { settledCount: Number(res.meta?.changes ?? 0), batchId };
}

export async function ensureDefaultRoutines(db: D1Database): Promise<void> {
  const nowIso = new Date().toISOString();
  const defaults = [
    { key: 'bom_dia', name: 'Bom Dia / Jornal da Casa', hhmm: '08:30' },
    { key: 'despensa_alertas', name: 'Alertas da Despensa & Receitas', hhmm: '10:00' },
    { key: 'boa_noite', name: 'Boa Noite / Lembrete Leve', hhmm: '22:00' },
    { key: 'ociosidade', name: 'Checagem de Ociosidade', hhmm: null },
    { key: 'cobranca', name: 'Resumo de Finanças da Casa', hhmm: '19:00' },
    { key: 'garbage_collector', name: 'Limpeza de Logs e Ações Expiradas', hhmm: '04:00' },
  ];

  await db.batch(
    defaults.map((d) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO inara_routines
             (id, routine_key, name, schedule_hhmm, days_of_week_json, is_active, updated_at)
           VALUES (?, ?, ?, ?, '[0,1,2,3,4,5,6]', 1, ?)`
        )
        .bind(createId('irt'), d.key, d.name, d.hhmm, nowIso)
    )
  );
}

export async function listRoutines(db: D1Database): Promise<InaraRoutineDto[]> {
  await ensureDefaultRoutines(db);
  const rows = await db
    .prepare(`SELECT * FROM inara_routines ORDER BY routine_key ASC`)
    .all<{
      id: string;
      routine_key: string;
      name: string;
      schedule_hhmm: string | null;
      days_of_week_json: string;
      is_active: number;
      last_run_date: string | null;
      last_run_at: string | null;
      updated_at: string;
    }>();

  return (rows.results ?? []).map((r) => {
    let days = [0, 1, 2, 3, 4, 5, 6];
    try {
      const parsed = JSON.parse(r.days_of_week_json);
      if (Array.isArray(parsed)) {
        days = parsed.filter((d) => typeof d === 'number');
      }
    } catch {
      // default
    }
    return {
      id: r.id,
      routineKey: r.routine_key,
      name: r.name,
      scheduleHhmm: r.schedule_hhmm ?? null,
      daysOfWeek: days,
      isActive: r.is_active === 1,
      lastRunDate: r.last_run_date ?? null,
      lastRunAt: r.last_run_at ?? null,
      updatedAt: r.updated_at,
    };
  });
}

export async function getLatestDailyJournal(
  db: D1Database
): Promise<InaraDailyJournalDto | null> {
  const row = await db
    .prepare(`SELECT * FROM inara_daily_journal ORDER BY journal_date DESC LIMIT 1`)
    .first<{
      id: string;
      journal_date: string;
      content: string;
      weather_summary: string;
      created_at: string;
    }>();

  if (!row) return null;
  return {
    id: row.id,
    journalDate: row.journal_date,
    content: row.content,
    weatherSummary: row.weather_summary ?? '',
    createdAt: row.created_at,
  };
}

export async function listDailyJournals(
  db: D1Database,
  limit = 14
): Promise<InaraDailyJournalDto[]> {
  const rows = await db
    .prepare(`SELECT * FROM inara_daily_journal ORDER BY journal_date DESC LIMIT ?`)
    .bind(Math.max(1, Math.min(30, limit)))
    .all<{
      id: string;
      journal_date: string;
      content: string;
      weather_summary: string;
      created_at: string;
    }>();

  return (rows.results ?? []).map((row) => ({
    id: row.id,
    journalDate: row.journal_date,
    content: row.content,
    weatherSummary: row.weather_summary ?? '',
    createdAt: row.created_at,
  }));
}
