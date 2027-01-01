export type MealSlotKey = 'cafe' | 'almoco' | 'lanche' | 'jantar' | 'ceia';
export type NutritionLogSlot = MealSlotKey | 'agua';

export const MEAL_SLOTS: { key: MealSlotKey; label: string }[] = [
  { key: 'cafe', label: 'Café' },
  { key: 'almoco', label: 'Almoço' },
  { key: 'lanche', label: 'Lanche' },
  { key: 'jantar', label: 'Jantar' },
  { key: 'ceia', label: 'Ceia' },
];

export function getMealSlotLabel(slot: NutritionLogSlot): string {
  if (slot === 'agua') return 'Água';
  return MEAL_SLOTS.find((s) => s.key === slot)?.label ?? slot;
}

export interface NutritionTargets {
  dailyKcalBase: number;
  bonusKcalReserve: number;
  proteinGTarget: number;
  waterMlTarget: number;
}

export const DEFAULT_NUTRITION_TARGETS: NutritionTargets = {
  dailyKcalBase: 2000,
  bonusKcalReserve: 300,
  proteinGTarget: 140,
  waterMlTarget: 2500,
};

export interface NutritionLogCountable {
  logType: 'meal' | 'water';
  kcal: number;
  proteinG: number;
  waterMl: number;
  deletedAt?: string | null;
}

export interface NutritionSummary {
  totalKcal: number;
  baseTarget: number;
  bonusTarget: number;
  totalCeiling: number;
  baseUsedKcal: number;
  baseRemainingKcal: number;
  basePct: number;
  bonusUsedKcal: number;
  bonusRemainingKcal: number;
  bonusPct: number;
  overCeilingKcal: number;
  kcalZone: 'base' | 'bonus' | 'above_reserve';
  totalProteinG: number;
  proteinTarget: number;
  proteinPct: number;
  totalWaterMl: number;
  waterTarget: number;
  waterPct: number;
  waterGoalReached: boolean;
  mealsCount: number;
  waterLogsCount: number;
}

export function computeNutritionSummary(input: {
  logs: NutritionLogCountable[];
  targets: NutritionTargets;
}): NutritionSummary {
  const baseTarget = Math.max(100, Math.round(input.targets.dailyKcalBase));
  const bonusTarget = Math.max(0, Math.round(input.targets.bonusKcalReserve));
  const totalCeiling = baseTarget + bonusTarget;
  const proteinTarget = Math.max(10, Math.round(input.targets.proteinGTarget));
  const waterTarget = Math.max(250, Math.round(input.targets.waterMlTarget));

  let totalKcal = 0;
  let totalProteinG = 0;
  let totalWaterMl = 0;
  let mealsCount = 0;
  let waterLogsCount = 0;

  for (const log of input.logs) {
    if (log.deletedAt) continue;
    if (log.logType === 'meal') {
      mealsCount += 1;
      totalKcal += Math.max(0, Math.round(log.kcal || 0));
      totalProteinG += Math.max(0, Number(log.proteinG || 0));
    } else if (log.logType === 'water') {
      waterLogsCount += 1;
      totalWaterMl += Math.max(0, Math.round(log.waterMl || 0));
    }
  }

  totalProteinG = Math.round(totalProteinG * 10) / 10;

  const baseUsedKcal = Math.min(totalKcal, baseTarget);
  const baseRemainingKcal = Math.max(0, baseTarget - totalKcal);
  const basePct = Math.min(100, Math.round((baseUsedKcal / baseTarget) * 100));

  const overflowAfterBase = Math.max(0, totalKcal - baseTarget);
  const bonusUsedKcal = bonusTarget > 0 ? Math.min(overflowAfterBase, bonusTarget) : 0;
  const bonusRemainingKcal = Math.max(0, bonusTarget - bonusUsedKcal);
  const bonusPct =
    bonusTarget > 0 ? Math.min(100, Math.round((bonusUsedKcal / bonusTarget) * 100)) : 0;

  const overCeilingKcal = Math.max(0, totalKcal - totalCeiling);
  const kcalZone: NutritionSummary['kcalZone'] =
    totalKcal <= baseTarget
      ? 'base'
      : totalKcal <= totalCeiling
      ? 'bonus'
      : 'above_reserve';

  const proteinPct = Math.min(100, Math.round((totalProteinG / proteinTarget) * 100));
  const waterPct = Math.min(100, Math.round((totalWaterMl / waterTarget) * 100));

  return {
    totalKcal,
    baseTarget,
    bonusTarget,
    totalCeiling,
    baseUsedKcal,
    baseRemainingKcal,
    basePct,
    bonusUsedKcal,
    bonusRemainingKcal,
    bonusPct,
    overCeilingKcal,
    kcalZone,
    totalProteinG,
    proteinTarget,
    proteinPct,
    totalWaterMl,
    waterTarget,
    waterPct,
    waterGoalReached: totalWaterMl >= waterTarget,
    mealsCount,
    waterLogsCount,
  };
}
