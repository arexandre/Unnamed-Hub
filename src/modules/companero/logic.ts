import { addLogicalDays } from '@/core/time';
import type { LogicalDate, MealEntry, MealLabel, SatietyLevel } from '@/core/types';

export const MEAL_LABELS: MealLabel[] = [
  'Café da manhã',
  'Almoço',
  'Lanche',
  'Jantar',
  'Outro',
];

export const SATIETY_OPTIONS: { value: SatietyLevel; label: string }[] = [
  { value: 1, label: 'Pouco' },
  { value: 2, label: 'Bem' },
  { value: 3, label: 'Muito' },
  { value: 4, label: 'Além da conta' },
];

export function getSatietyLabel(level: SatietyLevel): string {
  return SATIETY_OPTIONS.find((o) => o.value === level)?.label ?? String(level);
}

export function getWeeklyMealSummary(meals: MealEntry[], logicalToday: LogicalDate) {
  const start = addLogicalDays(logicalToday, -6);
  const weekMeals = meals.filter((m) => m.logicalDate >= start && m.logicalDate <= logicalToday);
  const counts: Record<SatietyLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const meal of weekMeals) {
    counts[meal.satiety] += 1;
  }
  return {
    total: weekMeals.length,
    counts,
    maxCount: Math.max(1, counts[1], counts[2], counts[3], counts[4]),
  };
}
