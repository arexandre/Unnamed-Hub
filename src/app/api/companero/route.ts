import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { loadUserRules } from '@/core/db/rulesService';
import { resolveCompaneroDayTargets } from '@/core/rules/moduleRules';
import {
  computeNutritionSummary,
  DEFAULT_NUTRITION_TARGETS,
  type MealSlotKey,
  type NutritionLogSlot,
  type NutritionTargets,
} from '@/core/sprint2/companero';
import type { D1NutritionLog, D1NutritionPreset } from '@/core/sprint2/types';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

interface TargetsRow {
  daily_kcal_base: number;
  bonus_kcal_reserve: number;
  protein_g_target: number;
  water_ml_target: number;
}

interface LogRow {
  id: string;
  business_date: string;
  log_type: 'meal' | 'water';
  meal_slot: NutritionLogSlot;
  title: string;
  kcal: number;
  protein_g: number;
  water_ml: number;
  habit_event_id: string | null;
  deleted_at: string | null;
  created_at: string;
}

interface PresetRow {
  id: string;
  title: string;
  meal_slot: MealSlotKey;
  kcal: number;
  protein_g: number;
  use_count: number;
  created_at: string;
  updated_at: string;
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'companero' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const url = new URL(request.url);
  const dateParam = url.searchParams.get('date');
  const businessDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getLogicalDate(new Date());

  const [targetsRow, logsRes, presetsRes, rulesLoaded] = await Promise.all([
    db
      .prepare(
        `SELECT daily_kcal_base, bonus_kcal_reserve, protein_g_target, water_ml_target
           FROM nutrition_targets
          WHERE user_id = ?`
      )
      .bind(user.id)
      .first<TargetsRow>(),
    db
      .prepare(
        `SELECT id, business_date, log_type, meal_slot, title, kcal, protein_g, water_ml,
                habit_event_id, deleted_at, created_at
           FROM nutrition_logs
          WHERE user_id = ? AND business_date = ? AND deleted_at IS NULL
          ORDER BY created_at DESC`
      )
      .bind(user.id, businessDate)
      .all<LogRow>(),
    db
      .prepare(
        `SELECT id, title, meal_slot, kcal, protein_g, use_count, created_at, updated_at
           FROM nutrition_presets
          WHERE user_id = ?
          ORDER BY use_count DESC, updated_at DESC
          LIMIT 30`
      )
      .bind(user.id)
      .all<PresetRow>(),
    loadUserRules(db, user.id),
  ]);

  const resolvedDay = resolveCompaneroDayTargets({
    businessDate,
    academiaRule: rulesLoaded.moduleRules.academia,
    companeroRule: rulesLoaded.moduleRules.companero,
  });

  const targets: NutritionTargets =
    resolvedDay.dayType !== 'default'
      ? { ...resolvedDay.targets }
      : targetsRow
      ? {
          dailyKcalBase: Number(targetsRow.daily_kcal_base),
          bonusKcalReserve: Number(targetsRow.bonus_kcal_reserve),
          proteinGTarget: Number(targetsRow.protein_g_target),
          waterMlTarget: Number(targetsRow.water_ml_target),
        }
      : { ...resolvedDay.targets };

  const logs: D1NutritionLog[] = (logsRes.results ?? []).map((row) => ({
    id: row.id,
    businessDate: row.business_date,
    logType: row.log_type,
    mealSlot: row.meal_slot,
    title: row.title,
    kcal: Number(row.kcal ?? 0),
    proteinG: Number(row.protein_g ?? 0),
    waterMl: Number(row.water_ml ?? 0),
    habitEventId: row.habit_event_id,
    createdAt: row.created_at,
  }));

  const presets: D1NutritionPreset[] = (presetsRes.results ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    mealSlot: row.meal_slot,
    kcal: Number(row.kcal ?? 0),
    proteinG: Number(row.protein_g ?? 0),
    useCount: Number(row.use_count ?? 1),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const summary = computeNutritionSummary({ logs, targets });

  return NextResponse.json({
    ok: true,
    businessDate,
    dayType: resolvedDay.dayType,
    dayTypeLabel: resolvedDay.dayTypeLabel,
    bonusReserveAutoActive: resolvedDay.bonusReserveAutoActive,
    targets,
    summary,
    logs,
    presets,
  });
}
