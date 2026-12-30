import { addLogicalDays } from '@/core/time';
import type { EnergyLevel, LogicalDate, WorkoutEntry, WorkoutTurn, WorkoutType } from '@/core/types';

export const WORKOUT_TYPES: WorkoutType[] = [
  'Inferiores',
  'Superiores',
  'Cardio',
  'Full body',
  'Descanso planejado',
];

export const WORKOUT_TURNS: WorkoutTurn[] = ['Manhã', 'Tarde', 'Noite'];

export const ENERGY_LEVELS: EnergyLevel[] = ['Baixa', 'Normal', 'Alta'];

export function getWeeklyWorkoutCount(workouts: WorkoutEntry[], logicalToday: LogicalDate): number {
  const start = addLogicalDays(logicalToday, -6);
  return workouts.filter((w) => w.logicalDate >= start && w.logicalDate <= logicalToday).length;
}
