import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  computeAssistedRoutineVitality,
  resolveSolarGuardian,
  VITALITY_POINTS,
} from '@/core/avenca/clinicalEngine';
import { ensureAvencaProfile, recordVitalityLog } from '@/core/avenca/d1Store';
import { emitAvencaHabitEvent } from '@/core/avenca/hubAdapter';
import { createId } from '@/core/id';
import type { AvencaShift } from '@/core/sprint4/avenca';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    businessDate?: unknown;
    shift?: unknown;
    mode?: unknown;
    completedStepIds?: unknown;
    usedProductIds?: unknown;
    notes?: unknown;
    clientEventId?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const businessDate =
    typeof body.businessDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.businessDate)
      ? body.businessDate
      : getLogicalDate(now);
  const shift: AvencaShift =
    body.shift === 'manha' || body.shift === 'noite'
      ? body.shift
      : resolveSolarGuardian(now).shift;
  const mode: 'assisted' | 'unassisted' =
    body.mode === 'unassisted' ? 'unassisted' : 'assisted';
  const completedStepIds = Array.isArray(body.completedStepIds)
    ? body.completedStepIds.filter((x): x is string => typeof x === 'string')
    : [];
  const usedProductIds = Array.isArray(body.usedProductIds)
    ? body.usedProductIds.filter((x): x is string => typeof x === 'string')
    : [];
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';

  const [existing, otherShiftLog, profile] = await Promise.all([
    auth.db
      .prepare(
        `SELECT id, habit_event_id, created_at
           FROM avenca_logs
          WHERE user_id = ? AND business_date = ? AND shift = ? AND deleted_at IS NULL
          ORDER BY created_at DESC
          LIMIT 1`
      )
      .bind(auth.user.id, businessDate, shift)
      .first<{ id: string; habit_event_id: string | null; created_at: string }>(),
    auth.db
      .prepare(
        `SELECT id
           FROM avenca_logs
          WHERE user_id = ? AND business_date = ? AND shift = ? AND deleted_at IS NULL
          LIMIT 1`
      )
      .bind(auth.user.id, businessDate, shift === 'manha' ? 'noite' : 'manha')
      .first<{ id: string }>(),
    ensureAvencaProfile(auth.db, auth.user.id),
  ]);

  if (existing) {
    await auth.db
      .prepare(
        `UPDATE avenca_logs
            SET completed_step_ids_json = ?, notes = ?, updated_at = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(JSON.stringify(completedStepIds), notes, nowIso, existing.id, auth.user.id)
      .run();

    let clientEventId: string | null = null;
    if (existing.habit_event_id) {
      const evt = await auth.db
        .prepare('SELECT client_event_id FROM habit_events WHERE id = ?')
        .bind(existing.habit_event_id)
        .first<{ client_event_id: string }>();
      clientEventId = evt?.client_event_id ?? null;
    }

    return NextResponse.json({
      ok: true,
      log: {
        id: existing.id,
        businessDate,
        shift,
        completedStepIds,
        notes,
        habitEventId: existing.habit_event_id,
        createdAt: existing.created_at,
        updatedAt: nowIso,
      },
      eventId: existing.habit_event_id,
      clientEventId,
      deduplicated: true,
      vitalityAwarded: 0,
      growthAdvanced: false,
    });
  }

  const evtResult = await emitAvencaHabitEvent(auth.db, {
    userId: auth.user.id,
    shift,
    businessDate,
    completedCount: completedStepIds.length || usedProductIds.length,
    clientEventId: typeof body.clientEventId === 'string' ? body.clientEventId : undefined,
    createdAt: nowIso,
  });

  const id = createId('avl');
  await auth.db
    .prepare(
      `INSERT INTO avenca_logs
         (id, user_id, business_date, shift, completed_step_ids_json, notes, habit_event_id,
          deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      businessDate,
      shift,
      JSON.stringify(completedStepIds),
      notes,
      evtResult.eventId,
      nowIso,
      nowIso
    )
    .run();

  let vitalityAwarded = 0;
  let growthAdvanced = false;
  let nextGrowthDays = profile.plantGrowthDays;
  let nextStreakDays = profile.plantStreakDays;
  let nextPoints = profile.plantPoints;

  if (mode === 'assisted') {
    const award = computeAssistedRoutineVitality({
      shift,
      today: businessDate,
      lastCheckinDate: profile.lastCheckinDate,
      currentGrowthDays: profile.plantGrowthDays,
      currentStreakDays: profile.plantStreakDays,
      alreadyDoneOtherShiftToday: Boolean(otherShiftLog?.id),
    });

    vitalityAwarded = award.totalPoints;
    growthAdvanced = award.growthAdvanced;
    nextGrowthDays = award.nextGrowthDays;
    nextStreakDays = award.nextStreakDays;
    nextPoints = profile.plantPoints + award.totalPoints;

    await recordVitalityLog(auth.db, {
      userId: auth.user.id,
      actionType: award.actionType,
      points: award.basePoints,
      loggedDate: businessDate,
      habitEventId: evtResult.eventId,
      createdAt: nowIso,
    });

    if (award.fullDayBonusPoints > 0) {
      await recordVitalityLog(auth.db, {
        userId: auth.user.id,
        actionType: 'full_day_bonus',
        points: award.fullDayBonusPoints,
        loggedDate: businessDate,
        habitEventId: evtResult.eventId,
        createdAt: nowIso,
      });
    }

    // Increment bottle usage_count for used products
    const productIdsToBump = Array.from(new Set(usedProductIds));
    for (const pid of productIdsToBump) {
      await auth.db
        .prepare(
          `INSERT INTO avenca_product_meta (product_id, user_id, usage_count, updated_at)
           VALUES (?, ?, 1, ?)
           ON CONFLICT(product_id) DO UPDATE SET
             usage_count = avenca_product_meta.usage_count + 1,
             updated_at = excluded.updated_at`
        )
        .bind(pid, auth.user.id, nowIso)
        .run();
    }

    await auth.db
      .prepare(
        `UPDATE avenca_profiles
            SET plant_growth_days = ?,
                plant_streak_days = ?,
                plant_points = ?,
                last_checkin_date = ?,
                thirsty = 0,
                active_player_step_json = '{}',
                updated_at = ?
          WHERE user_id = ?`
      )
      .bind(nextGrowthDays, nextStreakDays, nextPoints, businessDate, nowIso, auth.user.id)
      .run();
  } else {
    // Unassisted 1-tap check-in: keeps plant alive & scores Hub without advancing plant_growth_days
    vitalityAwarded = VITALITY_POINTS.unassisted_checkin;
    nextPoints = profile.plantPoints + vitalityAwarded;

    await recordVitalityLog(auth.db, {
      userId: auth.user.id,
      actionType: 'unassisted_checkin',
      points: vitalityAwarded,
      loggedDate: businessDate,
      habitEventId: evtResult.eventId,
      createdAt: nowIso,
    });

    await auth.db
      .prepare(
        `UPDATE avenca_profiles
            SET plant_points = ?,
                last_checkin_date = COALESCE(last_checkin_date, ?),
                thirsty = 0,
                updated_at = ?
          WHERE user_id = ?`
      )
      .bind(nextPoints, businessDate, nowIso, auth.user.id)
      .run();
  }

  return NextResponse.json(
    {
      ok: true,
      log: {
        id,
        businessDate,
        shift,
        completedStepIds,
        notes,
        habitEventId: evtResult.eventId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      eventId: evtResult.eventId,
      clientEventId: evtResult.clientEventId,
      deduplicated: evtResult.deduplicated,
      vitalityAwarded,
      growthAdvanced,
      plantGrowthDays: nextGrowthDays,
      plantPoints: nextPoints,
    },
    { status: 201 }
  );
}
