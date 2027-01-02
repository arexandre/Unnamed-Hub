import type { AuthUser } from '../auth/types';
import { createId } from '../id';
import {
  computeNextRecurrenceDate,
  type InaraAreaKey,
  type InaraTaskPriority,
  type InaraTaskRecurrence,
  type InaraTaskStatus,
  type ShoppingCategoryKey,
} from '../sprint3/inara';
import type {
  HouseholdMemberDto,
  InaraNoteDto,
  InaraOverviewResponse,
  InaraShoppingItemDto,
  InaraTaskDto,
} from '../sprint3/types';
import { getLogicalDate } from '../time';
import { formatSaoPauloHhmm } from '../timeWindows';
import { loadHouseholdAvailability } from './calendarService';
import type { D1Database } from './d1';
import { insertHabitEvent } from './habitEventHelper';

const VALID_STATUSES = new Set<string>(['todo', 'doing', 'done']);
const VALID_PRIORITIES = new Set<string>(['low', 'normal', 'high']);
const VALID_RECURRENCES = new Set<string>(['none', 'daily', 'weekly', 'monthly']);
const VALID_AREAS = new Set<string>([
  'cozinha',
  'banheiro',
  'sala',
  'quarto',
  'lavanderia',
  'pets',
  'geral',
]);
const VALID_SHOPPING_CATS = new Set<string>([
  'mercado',
  'limpeza',
  'hortifruti',
  'pets',
  'farmacia',
  'casa',
]);

interface MemberRow {
  id: string;
  username: string;
  display_name: string;
  role: string;
}

interface TaskRow {
  id: string;
  title: string;
  description: string;
  area: string;
  status: InaraTaskStatus;
  priority: InaraTaskPriority;
  due_date: string | null;
  recurrence: InaraTaskRecurrence;
  assigned_to_user_id: string | null;
  assigned_to_name: string | null;
  created_by_user_id: string;
  completed_by_user_id: string | null;
  completed_at: string | null;
  habit_event_id: string | null;
  created_at: string;
  updated_at: string;
}

interface ShoppingRow {
  id: string;
  name: string;
  category: ShoppingCategoryKey;
  quantity: string;
  is_checked: number;
  is_recurring: number;
  added_by_user_id: string;
  checked_by_user_id: string | null;
  updated_at: string;
  created_at: string;
}

interface NoteRow {
  id: string;
  title: string;
  body: string;
  pinned: number;
  author_user_id: string;
  author_name: string | null;
  created_at: string;
  updated_at: string;
}

function mapTask(row: TaskRow): InaraTaskDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    area: (VALID_AREAS.has(row.area) ? row.area : 'geral') as InaraAreaKey,
    status: row.status,
    priority: row.priority,
    dueDate: row.due_date,
    recurrence: row.recurrence,
    assignedToUserId: row.assigned_to_user_id,
    assignedToName: row.assigned_to_name ?? null,
    createdByUserId: row.created_by_user_id,
    completedByUserId: row.completed_by_user_id,
    completedAt: row.completed_at,
    habitEventId: row.habit_event_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapShopping(row: ShoppingRow): InaraShoppingItemDto {
  return {
    id: row.id,
    name: row.name,
    category: (VALID_SHOPPING_CATS.has(row.category)
      ? row.category
      : 'mercado') as ShoppingCategoryKey,
    quantity: row.quantity ?? '',
    isChecked: row.is_checked === 1,
    isRecurring: row.is_recurring === 1,
    addedByUserId: row.added_by_user_id,
    checkedByUserId: row.checked_by_user_id,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

function mapNote(row: NoteRow): InaraNoteDto {
  return {
    id: row.id,
    title: row.title ?? '',
    body: row.body,
    pinned: row.pinned === 1,
    authorUserId: row.author_user_id,
    authorName: row.author_name ?? 'Casa',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getInaraOverview(
  db: D1Database,
  user: AuthUser
): Promise<InaraOverviewResponse> {
  const logicalToday = getLogicalDate(new Date());

  const [membersRes, tasksRes, shoppingRes, notesRes] = await Promise.all([
    db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.role
           FROM users u
           LEFT JOIN auth_users au ON au.id = u.id
          WHERE (u.in_household = 1 OR u.role = 'admin')
            AND (au.id IS NULL OR au.is_active = 1)
          ORDER BY u.display_name ASC`
      )
      .all<MemberRow>(),
    db
      .prepare(
        `SELECT t.*, u.display_name AS assigned_to_name
           FROM inara_tasks t
           LEFT JOIN users u ON u.id = t.assigned_to_user_id
          WHERE t.deleted_at IS NULL
          ORDER BY
            CASE t.status WHEN 'doing' THEN 0 WHEN 'todo' THEN 1 ELSE 2 END,
            CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END,
            t.due_date ASC,
            CASE t.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,
            t.created_at DESC
          LIMIT 250`
      )
      .all<TaskRow>(),
    db
      .prepare(
        `SELECT * FROM inara_shopping_items
          ORDER BY is_checked ASC, category ASC, updated_at DESC
          LIMIT 250`
      )
      .all<ShoppingRow>(),
    db
      .prepare(
        `SELECT n.*, u.display_name AS author_name
           FROM inara_notes n
           LEFT JOIN users u ON u.id = n.author_user_id
          WHERE n.deleted_at IS NULL
          ORDER BY n.pinned DESC, n.updated_at DESC
          LIMIT 100`
      )
      .all<NoteRow>(),
  ]);

  const nowHhmm = formatSaoPauloHhmm(new Date());
  const householdAvailability = await loadHouseholdAvailability(db, logicalToday, nowHhmm);

  const members: HouseholdMemberDto[] = (membersRes.results ?? []).map((m) => ({
    id: m.id,
    username: m.username,
    displayName: m.display_name,
    role: m.role,
  }));

  return {
    ok: true,
    logicalToday,
    currentUserId: user.id,
    members,
    householdAvailability,
    tasks: (tasksRes.results ?? []).map(mapTask),
    shoppingItems: (shoppingRes.results ?? []).map(mapShopping),
    notes: (notesRes.results ?? []).map(mapNote),
  };
}

export async function createInaraTaskRecord(
  db: D1Database,
  user: AuthUser,
  body: Record<string, unknown>
): Promise<{ ok: true; task: InaraTaskDto } | { ok: false; status: number; error: string }> {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) {
    return { ok: false, status: 400, error: 'Informe o título da tarefa.' };
  }

  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 500) : '';
  const area =
    typeof body.area === 'string' && VALID_AREAS.has(body.area) ? body.area : 'geral';
  const priority: InaraTaskPriority =
    typeof body.priority === 'string' && VALID_PRIORITIES.has(body.priority)
      ? (body.priority as InaraTaskPriority)
      : 'normal';
  const recurrence: InaraTaskRecurrence =
    typeof body.recurrence === 'string' && VALID_RECURRENCES.has(body.recurrence)
      ? (body.recurrence as InaraTaskRecurrence)
      : 'none';
  const dueDate =
    typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)
      ? body.dueDate
      : null;
  const assignedToUserId =
    typeof body.assignedToUserId === 'string' && body.assignedToUserId.trim()
      ? body.assignedToUserId.trim()
      : null;

  const id = createId('it');
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO inara_tasks
         (id, title, description, area, status, priority, due_date, recurrence, assigned_to_user_id, created_by_user_id, completed_by_user_id, completed_at, habit_event_id, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'todo', ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?)`
    )
    .bind(
      id,
      title.slice(0, 140),
      description,
      area,
      priority,
      dueDate,
      recurrence,
      assignedToUserId,
      user.id,
      nowIso,
      nowIso
    )
    .run();

  const row = await db
    .prepare(
      `SELECT t.*, u.display_name AS assigned_to_name
         FROM inara_tasks t
         LEFT JOIN users u ON u.id = t.assigned_to_user_id
        WHERE t.id = ?`
    )
    .bind(id)
    .first<TaskRow>();

  return { ok: true, task: mapTask(row!) };
}

export async function updateInaraTaskRecord(
  db: D1Database,
  user: AuthUser,
  id: string,
  body: Record<string, unknown>
): Promise<
  | {
      ok: true;
      task: InaraTaskDto;
      spawnedTask: InaraTaskDto | null;
      eventId: string | null;
      clientEventId: string | null;
    }
  | { ok: false; status: number; error: string }
> {
  const existing = await db
    .prepare(
      `SELECT t.*, u.display_name AS assigned_to_name
         FROM inara_tasks t
         LEFT JOIN users u ON u.id = t.assigned_to_user_id
        WHERE t.id = ? AND t.deleted_at IS NULL`
    )
    .bind(id)
    .first<TaskRow>();

  if (!existing) {
    return { ok: false, status: 404, error: 'Tarefa não encontrada.' };
  }

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 140)
      : existing.title;
  const description =
    typeof body.description === 'string'
      ? body.description.trim().slice(0, 500)
      : existing.description;
  const area =
    typeof body.area === 'string' && VALID_AREAS.has(body.area)
      ? body.area
      : existing.area;
  const priority: InaraTaskPriority =
    typeof body.priority === 'string' && VALID_PRIORITIES.has(body.priority)
      ? (body.priority as InaraTaskPriority)
      : existing.priority;
  const recurrence: InaraTaskRecurrence =
    typeof body.recurrence === 'string' && VALID_RECURRENCES.has(body.recurrence)
      ? (body.recurrence as InaraTaskRecurrence)
      : existing.recurrence;
  const dueDate =
    body.dueDate === null || body.dueDate === ''
      ? null
      : typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)
      ? body.dueDate
      : existing.due_date;
  const assignedToUserId =
    body.assignedToUserId === null || body.assignedToUserId === ''
      ? null
      : typeof body.assignedToUserId === 'string'
      ? body.assignedToUserId.trim()
      : existing.assigned_to_user_id;

  const nextStatus: InaraTaskStatus =
    typeof body.status === 'string' && VALID_STATUSES.has(body.status)
      ? (body.status as InaraTaskStatus)
      : existing.status;

  const nowIso = new Date().toISOString();
  const logicalToday = getLogicalDate(new Date());

  let completedByUserId = existing.completed_by_user_id;
  let completedAt = existing.completed_at;
  let habitEventId = existing.habit_event_id;
  let emittedEventId: string | null = null;
  let emittedClientEventId: string | null = null;
  let spawnedTask: InaraTaskDto | null = null;

  if (existing.status !== 'done' && nextStatus === 'done') {
    const evt = await insertHabitEvent(db, {
      userId: user.id,
      moduleId: 'inara',
      actionType: 'tarefa_casa',
      points: 1,
      scope: 'household',
      logicalDate: logicalToday,
      payload: { label: title, taskId: id, area },
      createdAt: nowIso,
    });
    completedByUserId = user.id;
    completedAt = nowIso;
    habitEventId = evt.eventId;
    emittedEventId = evt.eventId;
    emittedClientEventId = evt.clientEventId;

    if (recurrence !== 'none') {
      const nextDue = computeNextRecurrenceDate(dueDate ?? logicalToday, recurrence);
      if (nextDue) {
        const nextId = createId('it');
        await db
          .prepare(
            `INSERT INTO inara_tasks
               (id, title, description, area, status, priority, due_date, recurrence, assigned_to_user_id, created_by_user_id, completed_by_user_id, completed_at, habit_event_id, deleted_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, 'todo', ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?)`
          )
          .bind(
            nextId,
            title,
            description,
            area,
            priority,
            nextDue,
            recurrence,
            assignedToUserId,
            user.id,
            nowIso,
            nowIso
          )
          .run();
        const nextRow = await db
          .prepare(
            `SELECT t.*, u.display_name AS assigned_to_name
               FROM inara_tasks t
               LEFT JOIN users u ON u.id = t.assigned_to_user_id
              WHERE t.id = ?`
          )
          .bind(nextId)
          .first<TaskRow>();
        if (nextRow) spawnedTask = mapTask(nextRow);
      }
    }
  } else if (existing.status === 'done' && nextStatus !== 'done') {
    if (existing.habit_event_id) {
      await db
        .prepare(
          `UPDATE habit_events
              SET deleted_at = ?
            WHERE id = ? AND deleted_at IS NULL`
        )
        .bind(nowIso, existing.habit_event_id)
        .run();
    }
    completedByUserId = null;
    completedAt = null;
    habitEventId = null;
  }

  await db
    .prepare(
      `UPDATE inara_tasks
          SET title = ?, description = ?, area = ?, status = ?, priority = ?, due_date = ?,
              recurrence = ?, assigned_to_user_id = ?, completed_by_user_id = ?, completed_at = ?,
              habit_event_id = ?, updated_at = ?
        WHERE id = ? AND deleted_at IS NULL`
    )
    .bind(
      title,
      description,
      area,
      nextStatus,
      priority,
      dueDate,
      recurrence,
      assignedToUserId,
      completedByUserId,
      completedAt,
      habitEventId,
      nowIso,
      id
    )
    .run();

  const syncedBoardStatus =
    nextStatus === 'done' ? 'done' : nextStatus === 'doing' ? 'in_progress' : 'todo';
  await db
    .prepare(
      `UPDATE inara_task_meta
          SET board_status = ?, updated_at = ?
        WHERE task_id = ?`
    )
    .bind(syncedBoardStatus, nowIso, id)
    .run()
    .catch(() => undefined);

  const updated = await db
    .prepare(
      `SELECT t.*, u.display_name AS assigned_to_name
         FROM inara_tasks t
         LEFT JOIN users u ON u.id = t.assigned_to_user_id
        WHERE t.id = ?`
    )
    .bind(id)
    .first<TaskRow>();

  return {
    ok: true,
    task: mapTask(updated!),
    spawnedTask,
    eventId: emittedEventId,
    clientEventId: emittedClientEventId,
  };
}

export async function softDeleteInaraTaskRecord(
  db: D1Database,
  id: string
): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const existing = await db
    .prepare('SELECT id, habit_event_id FROM inara_tasks WHERE id = ? AND deleted_at IS NULL')
    .bind(id)
    .first<{ id: string; habit_event_id: string | null }>();
  if (!existing) return false;

  await db
    .prepare('UPDATE inara_tasks SET deleted_at = ?, updated_at = ? WHERE id = ?')
    .bind(nowIso, nowIso, id)
    .run();

  if (existing.habit_event_id) {
    await db
      .prepare('UPDATE habit_events SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL')
      .bind(nowIso, existing.habit_event_id)
      .run();
  }
  return true;
}

export async function createShoppingItemRecord(
  db: D1Database,
  user: AuthUser,
  body: Record<string, unknown>
): Promise<{ ok: true; item: InaraShoppingItemDto } | { ok: false; status: number; error: string }> {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    return { ok: false, status: 400, error: 'Informe o nome do item.' };
  }
  const category =
    typeof body.category === 'string' && VALID_SHOPPING_CATS.has(body.category)
      ? body.category
      : 'mercado';
  const quantity = typeof body.quantity === 'string' ? body.quantity.trim().slice(0, 40) : '';
  const isRecurring = body.isRecurring === true ? 1 : 0;

  const id = createId('ish');
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO inara_shopping_items
         (id, name, category, quantity, is_checked, is_recurring, added_by_user_id, checked_by_user_id, updated_at, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, NULL, ?, ?)`
    )
    .bind(id, name.slice(0, 120), category, quantity, isRecurring, user.id, nowIso, nowIso)
    .run();

  const row = await db
    .prepare('SELECT * FROM inara_shopping_items WHERE id = ?')
    .bind(id)
    .first<ShoppingRow>();

  return { ok: true, item: mapShopping(row!) };
}

export async function updateShoppingItemRecord(
  db: D1Database,
  user: AuthUser,
  id: string,
  body: Record<string, unknown>
): Promise<{ ok: true; item: InaraShoppingItemDto } | { ok: false; status: number; error: string }> {
  const existing = await db
    .prepare('SELECT * FROM inara_shopping_items WHERE id = ?')
    .bind(id)
    .first<ShoppingRow>();
  if (!existing) {
    return { ok: false, status: 404, error: 'Item não encontrado.' };
  }

  const name =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 120)
      : existing.name;
  const category =
    typeof body.category === 'string' && VALID_SHOPPING_CATS.has(body.category)
      ? body.category
      : existing.category;
  const quantity =
    typeof body.quantity === 'string' ? body.quantity.trim().slice(0, 40) : existing.quantity;
  const isRecurring =
    typeof body.isRecurring === 'boolean' ? (body.isRecurring ? 1 : 0) : existing.is_recurring;
  const isChecked =
    typeof body.isChecked === 'boolean' ? (body.isChecked ? 1 : 0) : existing.is_checked;
  const checkedByUserId =
    isChecked === 1
      ? existing.is_checked === 1
        ? existing.checked_by_user_id
        : user.id
      : null;

  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `UPDATE inara_shopping_items
          SET name = ?, category = ?, quantity = ?, is_checked = ?, is_recurring = ?,
              checked_by_user_id = ?, updated_at = ?
        WHERE id = ?`
    )
    .bind(name, category, quantity, isChecked, isRecurring, checkedByUserId, nowIso, id)
    .run();

  const updated = await db
    .prepare('SELECT * FROM inara_shopping_items WHERE id = ?')
    .bind(id)
    .first<ShoppingRow>();

  return { ok: true, item: mapShopping(updated!) };
}

export async function deleteShoppingItemRecord(db: D1Database, id: string): Promise<boolean> {
  const res = await db.prepare('DELETE FROM inara_shopping_items WHERE id = ?').bind(id).run();
  return (res.meta.changes ?? 0) > 0;
}

export async function clearCheckedShoppingItemsRecord(
  db: D1Database
): Promise<{ resetRecurring: number; deletedOneOff: number }> {
  const nowIso = new Date().toISOString();
  const resetRes = await db
    .prepare(
      `UPDATE inara_shopping_items
          SET is_checked = 0, checked_by_user_id = NULL, updated_at = ?
        WHERE is_checked = 1 AND is_recurring = 1`
    )
    .bind(nowIso)
    .run();

  const deleteRes = await db
    .prepare('DELETE FROM inara_shopping_items WHERE is_checked = 1 AND is_recurring = 0')
    .run();

  return {
    resetRecurring: resetRes.meta.changes ?? 0,
    deletedOneOff: deleteRes.meta.changes ?? 0,
  };
}

export async function createInaraNoteRecord(
  db: D1Database,
  user: AuthUser,
  body: Record<string, unknown>
): Promise<{ ok: true; note: InaraNoteDto } | { ok: false; status: number; error: string }> {
  const noteBody = typeof body.body === 'string' ? body.body.trim() : '';
  if (!noteBody) {
    return { ok: false, status: 400, error: 'Escreva o texto do recado.' };
  }
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : '';
  const pinned = body.pinned === true ? 1 : 0;
  const id = createId('inote');
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO inara_notes (id, title, body, pinned, author_user_id, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`
    )
    .bind(id, title, noteBody.slice(0, 1000), pinned, user.id, nowIso, nowIso)
    .run();

  const row = await db
    .prepare(
      `SELECT n.*, u.display_name AS author_name
         FROM inara_notes n
         LEFT JOIN users u ON u.id = n.author_user_id
        WHERE n.id = ?`
    )
    .bind(id)
    .first<NoteRow>();

  return { ok: true, note: mapNote(row!) };
}

export async function updateInaraNoteRecord(
  db: D1Database,
  id: string,
  body: Record<string, unknown>
): Promise<{ ok: true; note: InaraNoteDto } | { ok: false; status: number; error: string }> {
  const existing = await db
    .prepare('SELECT * FROM inara_notes WHERE id = ? AND deleted_at IS NULL')
    .bind(id)
    .first<NoteRow>();
  if (!existing) {
    return { ok: false, status: 404, error: 'Recado não encontrado.' };
  }

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : existing.title;
  const noteBody =
    typeof body.body === 'string' && body.body.trim()
      ? body.body.trim().slice(0, 1000)
      : existing.body;
  const pinned = typeof body.pinned === 'boolean' ? (body.pinned ? 1 : 0) : existing.pinned;
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `UPDATE inara_notes
          SET title = ?, body = ?, pinned = ?, updated_at = ?
        WHERE id = ? AND deleted_at IS NULL`
    )
    .bind(title, noteBody, pinned, nowIso, id)
    .run();

  const row = await db
    .prepare(
      `SELECT n.*, u.display_name AS author_name
         FROM inara_notes n
         LEFT JOIN users u ON u.id = n.author_user_id
        WHERE n.id = ?`
    )
    .bind(id)
    .first<NoteRow>();

  return { ok: true, note: mapNote(row!) };
}

export async function softDeleteInaraNoteRecord(db: D1Database, id: string): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const res = await db
    .prepare('UPDATE inara_notes SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL')
    .bind(nowIso, nowIso, id)
    .run();
  return (res.meta.changes ?? 0) > 0;
}
