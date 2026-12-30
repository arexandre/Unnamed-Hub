import { MODULE_MAP } from '@/core/moduleRegistry';
import { diffLogicalDays, getMonthBounds, getWeekBounds } from '@/core/time';
import type { Goal, HabitEvent, LogicalDate } from '@/core/types';

export interface ComputedGoalProgress {
  goal: Goal;
  current: number;
  target: number;
  percent: number;
  done: boolean;
  metaLabel: string;
}

export function computeGoalProgress(
  goal: Goal,
  events: HabitEvent[],
  logicalToday: LogicalDate
): ComputedGoalProgress {
  if (goal.kind === 'frequency' && goal.moduleId) {
    const period = goal.period ?? 'week';
    const bounds = period === 'week' ? getWeekBounds(logicalToday) : getMonthBounds(logicalToday);
    const activeDays = new Set<LogicalDate>();

    for (const ev of events) {
      if (
        ev.moduleId === goal.moduleId &&
        ev.logicalDate >= bounds.start &&
        ev.logicalDate <= bounds.end
      ) {
        activeDays.add(ev.logicalDate);
      }
    }

    const current = activeDays.size;
    const percent = Math.min(100, Math.round((current / Math.max(1, goal.target)) * 100));
    const modName = MODULE_MAP[goal.moduleId]?.shortName ?? goal.moduleId;
    const periodLabel = period === 'week' ? 'esta semana' : 'neste mês';

    return {
      goal,
      current,
      target: goal.target,
      percent,
      done: current >= goal.target,
      metaLabel: `${modName} · ${periodLabel}`,
    };
  }

  const current = goal.completed ? goal.target : goal.current;
  const percent = Math.min(100, Math.round((current / Math.max(1, goal.target)) * 100));

  let metaLabel = 'Marco manual';
  if (goal.deadline) {
    const daysLeft = diffLogicalDays(logicalToday, goal.deadline);
    if (goal.completed) {
      metaLabel = 'Concluído';
    } else if (daysLeft < 0) {
      metaLabel = `Prazo vencido há ${Math.abs(daysLeft)}d`;
    } else if (daysLeft === 0) {
      metaLabel = 'Prazo hoje';
    } else {
      metaLabel = `Faltam ${daysLeft}d`;
    }
  } else if (goal.completed) {
    metaLabel = 'Concluído';
  }

  return {
    goal,
    current,
    target: goal.target,
    percent,
    done: goal.completed || current >= goal.target,
    metaLabel,
  };
}
