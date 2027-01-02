import { NextResponse } from 'next/server';
import {
  isModuleAllowedForUser,
  MODULE_DISABLED_BY_ADMIN_CODE,
  MODULE_DISABLED_BY_ADMIN_MESSAGE,
  type PermissionModuleKey,
} from '@/core/auth/policies';
import { requireAuth } from '@/core/auth/serverAuth';
import { loadUserAllowedModules } from '@/core/db/policiesService';
import { createId } from '@/core/id';
import { getLogicalDate } from '@/core/time';
import type { ModuleId } from '@/core/types';

export const dynamic = 'force-dynamic';

const VALID_MODULES = new Set<string>([
  'companero',
  'academia',
  'leitura',
  'avenca',
  'inara',
  'layers',
  'financas',
]);

interface HabitEventRow {
  id: string;
  client_event_id: string;
  user_id: string;
  scope: 'user' | 'household' | 'global';
  module_id: string;
  action_type: string;
  points: number;
  payload_json: string;
  logical_date: string;
  created_at: string;
  deleted_at: string | null;
}

function mapEvent(row: HabitEventRow) {
  let payload: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(row.payload_json);
    if (parsed && typeof parsed === 'object') payload = parsed as Record<string, unknown>;
  } catch {
    payload = {};
  }
  return {
    id: row.id,
    clientEventId: row.client_event_id,
    userId: row.user_id,
    scope: row.scope,
    moduleId: row.module_id as ModuleId,
    actionType: row.action_type,
    points: row.points,
    payload,
    logicalDate: row.logical_date,
    createdAt: row.created_at,
  };
}

export async function GET(request: Request) {
  const auth = await requireAuth(request, { allowRestricted: true, blockAdmin: true });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const url = new URL(request.url);
  const logicalDate = url.searchParams.get('date');

  let query: string;
  let bindings: unknown[];

  if (user.role === 'restricted_resident') {
    query = logicalDate
      ? `SELECT * FROM habit_events WHERE scope = 'household' AND logical_date = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 100`
      : `SELECT * FROM habit_events WHERE scope = 'household' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 100`;
    bindings = logicalDate ? [logicalDate] : [];
  } else {
    query = logicalDate
      ? `SELECT * FROM habit_events WHERE (user_id = ? OR scope = 'household') AND logical_date = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`
      : `SELECT * FROM habit_events WHERE (user_id = ? OR scope = 'household') AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`;
    bindings = logicalDate ? [user.id, logicalDate] : [user.id];
  }

  const res = await db.prepare(query).bind(...bindings).all<HabitEventRow>();
  return NextResponse.json({
    ok: true,
    events: (res.results ?? []).map(mapEvent),
  });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { allowRestricted: true, blockAdmin: true });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const moduleId = typeof body.moduleId === 'string' ? body.moduleId.trim() : '';
  if (!VALID_MODULES.has(moduleId)) {
    return NextResponse.json({ ok: false, error: 'moduleId inválido.' }, { status: 400 });
  }

  // Restricted residents can only write household/inara events.
  if (user.role === 'restricted_resident' && moduleId !== 'inara') {
    return NextResponse.json(
      { ok: false, error: 'Morador restrito só pode registrar tarefas da casa.' },
      { status: 403 }
    );
  }

  if (user.role === 'full_user') {
    const allowedModules = await loadUserAllowedModules(db, user.id);
    if (!isModuleAllowedForUser(allowedModules, moduleId as PermissionModuleKey)) {
      return NextResponse.json(
        {
          ok: false,
          error: MODULE_DISABLED_BY_ADMIN_MESSAGE,
          code: MODULE_DISABLED_BY_ADMIN_CODE,
        },
        { status: 403 }
      );
    }
    if (moduleId === 'inara' && !user.inHousehold) {
      return NextResponse.json(
        { ok: false, error: 'Vínculo com a casa necessário para registrar tarefas na Inara.' },
        { status: 403 }
      );
    }
  }

  const clientEventId =
    typeof body.clientEventId === 'string' && body.clientEventId.trim()
      ? body.clientEventId.trim()
      : createId('cli');
  const scope =
    user.role === 'restricted_resident'
      ? 'household'
      : body.scope === 'household' || body.scope === 'global'
      ? body.scope
      : 'user';
  const actionType =
    typeof body.actionType === 'string' && body.actionType.trim()
      ? body.actionType.trim()
      : 'check_in';
  const points =
    typeof body.points === 'number' && Number.isFinite(body.points)
      ? Math.max(0, Math.min(20, Math.round(body.points)))
      : 0;
  const logicalDate =
    typeof body.logicalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.logicalDate)
      ? body.logicalDate
      : getLogicalDate(new Date());
  const createdAt =
    typeof body.createdAt === 'string' && body.createdAt.trim()
      ? body.createdAt.trim()
      : new Date().toISOString();

  const payloadObj =
    body.payload && typeof body.payload === 'object' ? { ...body.payload } : {};
  if (typeof body.label === 'string' && body.label.trim()) {
    (payloadObj as Record<string, unknown>).label = body.label.trim();
  }

  const id = createId('evt');

  const insertResult = await db
    .prepare(
      `INSERT OR IGNORE INTO habit_events
         (id, client_event_id, user_id, scope, module_id, action_type, points, payload_json, logical_date, created_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`
    )
    .bind(
      id,
      clientEventId,
      user.id,
      scope,
      moduleId,
      actionType,
      points,
      JSON.stringify(payloadObj),
      logicalDate,
      createdAt
    )
    .run();

  const stored = await db
    .prepare('SELECT * FROM habit_events WHERE client_event_id = ?')
    .bind(clientEventId)
    .first<HabitEventRow>();

  return NextResponse.json(
    {
      ok: true,
      deduplicated: (insertResult.meta.changes ?? 0) === 0,
      event: stored ? mapEvent(stored) : null,
    },
    { status: (insertResult.meta.changes ?? 0) === 0 ? 200 : 201 }
  );
}
