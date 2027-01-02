import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  computeBioimpedanceComparison,
  countWeeklySessions,
  type GymBodyMetricRecord,
  type WorkoutSlotKey,
} from '@/core/sprint2/academia';
import type { D1GymWorkout } from '@/core/sprint2/types';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

interface WorkoutRow {
  id: string;
  business_date: string;
  session_slot: WorkoutSlotKey;
  split_label: string;
  duration_min: number | null;
  cardio_min: number | null;
  notes: string;
  habit_event_id: string | null;
  deleted_at: string | null;
  created_at: string;
}

interface MetricRow {
  id: string;
  measured_date: string;
  weight_kg: number;
  body_fat_pct: number | null;
  muscle_mass_kg: number | null;
  water_pct: number | null;
  notes: string;
  created_at: string;
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'academia' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const url = new URL(request.url);
  const dateParam = url.searchParams.get('date');
  const logicalToday =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getLogicalDate(new Date());

  const [creatineRow, workoutsRes, metricsRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, client_event_id FROM habit_events
          WHERE user_id = ?
            AND module_id = 'academia'
            AND action_type = 'creatina'
            AND logical_date = ?
            AND deleted_at IS NULL
          LIMIT 1`
      )
      .bind(user.id, logicalToday)
      .first<{ id: string; client_event_id: string }>(),
    db
      .prepare(
        `SELECT id, business_date, session_slot, split_label, duration_min, cardio_min,
                notes, habit_event_id, deleted_at, created_at
           FROM gym_workouts
          WHERE user_id = ? AND deleted_at IS NULL
          ORDER BY business_date DESC, created_at DESC
          LIMIT 30`
      )
      .bind(user.id)
      .all<WorkoutRow>(),
    db
      .prepare(
        `SELECT id, measured_date, weight_kg, body_fat_pct, muscle_mass_kg, water_pct, notes, created_at
           FROM gym_body_metrics
          WHERE user_id = ?
          ORDER BY measured_date DESC, created_at DESC
          LIMIT 20`
      )
      .bind(user.id)
      .all<MetricRow>(),
  ]);

  const workouts: D1GymWorkout[] = (workoutsRes.results ?? []).map((row) => ({
    id: row.id,
    businessDate: row.business_date,
    sessionSlot: row.session_slot,
    splitLabel: row.split_label,
    durationMin: row.duration_min !== null ? Number(row.duration_min) : null,
    cardioMin: row.cardio_min !== null ? Number(row.cardio_min) : null,
    notes: row.notes ?? '',
    habitEventId: row.habit_event_id,
    createdAt: row.created_at,
  }));

  const bodyMetrics: GymBodyMetricRecord[] = (metricsRes.results ?? []).map((row) => ({
    id: row.id,
    measuredDate: row.measured_date,
    weightKg: Number(row.weight_kg),
    bodyFatPct: row.body_fat_pct !== null ? Number(row.body_fat_pct) : null,
    muscleMassKg: row.muscle_mass_kg !== null ? Number(row.muscle_mass_kg) : null,
    waterPct: row.water_pct !== null ? Number(row.water_pct) : null,
    notes: row.notes ?? '',
    createdAt: row.created_at,
  }));

  const weeklyCount = countWeeklySessions(workouts, logicalToday);
  const todayCount = workouts.filter((w) => w.businessDate === logicalToday).length;
  const bioComparison = computeBioimpedanceComparison(bodyMetrics);

  return NextResponse.json({
    ok: true,
    logicalToday,
    creatineToday: {
      done: Boolean(creatineRow?.id),
      eventId: creatineRow?.id ?? null,
      clientEventId: creatineRow?.client_event_id ?? null,
    },
    workouts,
    weeklyCount,
    todayCount,
    bodyMetrics,
    bioComparison,
  });
}
