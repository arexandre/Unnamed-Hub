import { NextResponse } from 'next/server';
import { DEFAULT_INARA_SUGGESTION_TASK_STATUS } from '@/core/ai/config';
import { isModuleAllowedForUser } from '@/core/auth/policies';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { loadUserAllowedModules } from '@/core/db/policiesService';
import { createId } from '@/core/id';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set(['pending', 'accepted', 'adjusted', 'rejected']);

interface SuggestionPayloadMeta {
  moduleKey?: string;
  actionKind?: string;
  actionPayload?: {
    title?: string;
    dueDate?: string;
    eventDate?: string;
    startTime?: string;
    area?: string;
    category?: string;
  };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: {
    status?: unknown;
    title?: unknown;
    description?: unknown;
    applyAction?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const status = typeof body.status === 'string' ? body.status.trim() : '';
  if (!VALID_STATUSES.has(status)) {
    return NextResponse.json({ ok: false, error: 'Status inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare(
      'SELECT id, title, description, payload_json FROM ai_suggestions WHERE id = ? AND user_id = ?'
    )
    .bind(id, auth.user.id)
    .first<{ id: string; title: string; description: string; payload_json: string }>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Sugestão não encontrada.' }, { status: 404 });
  }

  const nextTitle =
    typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title;
  const nextDescription =
    typeof body.description === 'string' ? body.description.trim() : existing.description;
  const nowIso = new Date().toISOString();
  const resolvedAt = status === 'pending' ? null : nowIso;

  let appliedAction: string | null = null;
  if (status === 'accepted' && body.applyAction === true) {
    let meta: SuggestionPayloadMeta = {};
    try {
      const parsed = JSON.parse(existing.payload_json || '{}');
      if (parsed && typeof parsed === 'object') meta = parsed as SuggestionPayloadMeta;
    } catch {
      meta = {};
    }

    const allowedModules = await loadUserAllowedModules(auth.db, auth.user.id);
    const logicalToday = getLogicalDate(new Date());

    if (
      meta.actionKind === 'create_inara_task' &&
      auth.user.inHousehold &&
      isModuleAllowedForUser(allowedModules, 'inara')
    ) {
      const taskTitle = meta.actionPayload?.title?.trim() || nextTitle;
      const dueDate =
        meta.actionPayload?.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(meta.actionPayload.dueDate)
          ? meta.actionPayload.dueDate
          : logicalToday;
      const area = meta.actionPayload?.area?.trim() || 'geral';
      try {
        await auth.db
          .prepare(
            `INSERT INTO inara_tasks
               (id, title, description, area, status, priority, due_date, recurrence, assigned_to_user_id, created_by_user_id, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'normal', ?, 'none', ?, ?, ?, ?)`
          )
          .bind(
            createId('itask'),
            taskTitle,
            nextDescription,
            area,
            DEFAULT_INARA_SUGGESTION_TASK_STATUS,
            dueDate,
            auth.user.id,
            auth.user.id,
            nowIso,
            nowIso
          )
          .run();
        appliedAction = 'Tarefa criada na Inara.';
      } catch (err) {
        console.error('[ai/suggestions] Falha ao criar tarefa na Inara:', err);
        return NextResponse.json(
          { ok: false, error: 'Não foi possível criar a tarefa na Inara.' },
          { status: 500 }
        );
      }
    } else if (
      meta.actionKind === 'create_calendar_event' &&
      isModuleAllowedForUser(allowedModules, 'calendario')
    ) {
      const eventTitle = meta.actionPayload?.title?.trim() || nextTitle;
      const eventDate =
        meta.actionPayload?.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(meta.actionPayload.eventDate)
          ? meta.actionPayload.eventDate
          : logicalToday;
      const startTime =
        meta.actionPayload?.startTime && /^\d{2}:\d{2}$/.test(meta.actionPayload.startTime)
          ? meta.actionPayload.startTime
          : null;
      try {
        await auth.db
          .prepare(
            `INSERT INTO calendar_events
               (id, user_id, title, event_date, start_time, category, notes, is_household, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'pessoal', ?, 0, ?, ?)`
          )
          .bind(
            createId('cev'),
            auth.user.id,
            eventTitle,
            eventDate,
            startTime,
            nextDescription,
            nowIso,
            nowIso
          )
          .run();
        appliedAction = 'Compromisso criado no Calendário.';
      } catch (err) {
        console.error('[ai/suggestions] Falha ao criar compromisso no Calendário:', err);
        return NextResponse.json(
          { ok: false, error: 'Não foi possível criar o compromisso no Calendário.' },
          { status: 500 }
        );
      }
    }
  }

  await auth.db
    .prepare(
      `UPDATE ai_suggestions
          SET status = ?, title = ?, description = ?, resolved_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(status, nextTitle, nextDescription, resolvedAt, id, auth.user.id)
    .run();

  return NextResponse.json({
    ok: true,
    appliedAction,
    suggestion: { id, status, title: nextTitle, description: nextDescription, resolvedAt },
  });
}
