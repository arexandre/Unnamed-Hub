import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { loadUserAllowedModules } from '@/core/db/policiesService';
import { ensureUserSeeded } from '@/core/db/seedUser';
import { resolveUserSettings } from '@/core/settings/cascade';
import type { ModuleId } from '@/core/types';
import type { TimeWindow } from '@/core/timeWindows';

export const dynamic = 'force-dynamic';

interface TimeWindowRow {
  id: string;
  user_id: string;
  name: string;
  start_hhmm: string;
  end_hhmm: string;
  module_ids_json: string;
  sort_order: number;
  is_active: number;
}

function mapWindow(row: TimeWindowRow): TimeWindow {
  let moduleIds: ModuleId[] = [];
  try {
    const parsed = JSON.parse(row.module_ids_json);
    if (Array.isArray(parsed)) moduleIds = parsed as ModuleId[];
  } catch {
    moduleIds = [];
  }
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    startHhmm: row.start_hhmm,
    endHhmm: row.end_hhmm,
    moduleIds,
    sortOrder: row.sort_order,
    isActive: row.is_active === 1,
  };
}

export async function GET(request: Request) {
  const auth = await requireAuth(request, { allowRestricted: true });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  await ensureUserSeeded(db, user.id);

  if (user.role === 'restricted_resident') {
    return NextResponse.json({
      ok: true,
      user,
      pendingAiCount: 0,
      settings: { values: {}, meta: {} },
      timeWindows: [],
    });
  }

  const [settings, twRows, pendingRow, allowedModules] = await Promise.all([
    resolveUserSettings(db, user.id),
    db
      .prepare(
        `SELECT id, user_id, name, start_hhmm, end_hhmm, module_ids_json, sort_order, is_active
           FROM time_windows
          WHERE user_id = ?
          ORDER BY sort_order ASC, name ASC`
      )
      .bind(user.id)
      .all<TimeWindowRow>(),
    db
      .prepare(
        `SELECT COUNT(*) as total FROM ai_suggestions WHERE user_id = ? AND status = 'pending'`
      )
      .bind(user.id)
      .first<{ total: number }>(),
    loadUserAllowedModules(db, user.id),
  ]);

  return NextResponse.json({
    ok: true,
    user,
    authSource: user.authSource ?? 'env',
    allowedModules,
    pendingAiCount: user.aiEnabled ? (pendingRow?.total ?? 0) : 0,
    settings,
    timeWindows: (twRows.results ?? []).map(mapWindow),
  });
}
