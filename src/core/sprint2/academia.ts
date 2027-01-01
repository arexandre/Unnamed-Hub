import { addLogicalDays } from '../time';
import type { LogicalDate } from '../types';

export type WorkoutSlotKey = 'manha' | 'tarde' | 'noite' | 'livre';

export const WORKOUT_SLOTS: { key: WorkoutSlotKey; label: string }[] = [
  { key: 'manha', label: 'Manhã' },
  { key: 'tarde', label: 'Tarde' },
  { key: 'noite', label: 'Noite' },
  { key: 'livre', label: 'Livre' },
];

export const WORKOUT_SPLITS: string[] = [
  'Inferiores',
  'Superiores',
  'Cardio',
  'Full Body',
];

export interface GymBodyMetricRecord {
  id: string;
  measuredDate: LogicalDate;
  weightKg: number;
  bodyFatPct: number | null;
  muscleMassKg: number | null;
  waterPct: number | null;
  notes: string;
  createdAt: string;
}

export interface BioimpedanceComparison {
  latest: GymBodyMetricRecord | null;
  previous: GymBodyMetricRecord | null;
  weightDeltaKg: number | null;
  bodyFatDeltaPct: number | null;
  muscleMassDeltaKg: number | null;
  waterDeltaPct: number | null;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function diffOrNull(a: number | null | undefined, b: number | null | undefined): number | null {
  if (typeof a !== 'number' || typeof b !== 'number') return null;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return round1(a - b);
}

export function computeBioimpedanceComparison(
  metrics: GymBodyMetricRecord[]
): BioimpedanceComparison {
  if (metrics.length === 0) {
    return {
      latest: null,
      previous: null,
      weightDeltaKg: null,
      bodyFatDeltaPct: null,
      muscleMassDeltaKg: null,
      waterDeltaPct: null,
    };
  }

  const sorted = [...metrics].sort((a, b) => {
    if (a.measuredDate !== b.measuredDate) {
      return a.measuredDate < b.measuredDate ? 1 : -1;
    }
    return a.createdAt < b.createdAt ? 1 : -1;
  });

  const latest = sorted[0] ?? null;
  const previous = sorted[1] ?? null;

  return {
    latest,
    previous,
    weightDeltaKg: latest && previous ? diffOrNull(latest.weightKg, previous.weightKg) : null,
    bodyFatDeltaPct:
      latest && previous ? diffOrNull(latest.bodyFatPct, previous.bodyFatPct) : null,
    muscleMassDeltaKg:
      latest && previous ? diffOrNull(latest.muscleMassKg, previous.muscleMassKg) : null,
    waterDeltaPct:
      latest && previous ? diffOrNull(latest.waterPct, previous.waterPct) : null,
  };
}

export interface SparklineResult {
  points: string;
  coords: { x: number; y: number; value: number }[];
  min: number;
  max: number;
}

export function buildSparklinePoints(
  values: number[],
  width: number,
  height: number,
  pad = 8
): SparklineResult {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length === 0) {
    return { points: '', coords: [], min: 0, max: 0 };
  }

  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const range = max - min;
  const innerW = Math.max(1, width - pad * 2);
  const innerH = Math.max(1, height - pad * 2);

  const coords = clean.map((value, idx) => {
    const x =
      clean.length === 1 ? width / 2 : pad + (idx / (clean.length - 1)) * innerW;
    const y =
      range === 0 ? height / 2 : pad + (1 - (value - min) / range) * innerH;
    return {
      x: round1(x),
      y: round1(y),
      value,
    };
  });

  return {
    points: coords.map((c) => `${c.x},${c.y}`).join(' '),
    coords,
    min,
    max,
  };
}

export interface GymWorkoutCountable {
  businessDate: LogicalDate;
  deletedAt?: string | null;
}

export function countWeeklySessions(
  workouts: GymWorkoutCountable[],
  logicalToday: LogicalDate
): number {
  const start = addLogicalDays(logicalToday, -6);
  let count = 0;
  for (const w of workouts) {
    if (w.deletedAt) continue;
    if (w.businessDate >= start && w.businessDate <= logicalToday) {
      count += 1;
    }
  }
  return count;
}
