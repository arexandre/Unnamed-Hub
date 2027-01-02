import { addLogicalDays } from '../time';
import type { AvencaProductFull, AvencaVitalityLog, D1AvencaLog } from './types';

export type AvencaStatsPeriod = 'week' | 'month' | 'year' | 'all';

export interface AvencaStatsSeriesPoint {
  label: string;
  date: string;
  points: number;
  sessionsCount: number;
}

export interface AvencaTopProductStat {
  id: string;
  name: string;
  brand: string;
  bottleStyle: AvencaProductFull['bottleStyle'];
  bottleTone: AvencaProductFull['bottleTone'];
  accentColor: string | null;
  volume: string;
  usageCount: number;
}

export interface AvencaStatsSummary {
  period: AvencaStatsPeriod;
  adherencePct: number;
  totalPoints: number;
  assistedSessions: number;
  spfBoosts: number;
  activeDaysCount: number;
  totalDaysInWindow: number;
  series: AvencaStatsSeriesPoint[];
  topProducts: AvencaTopProductStat[];
  vitalityFeed: AvencaVitalityLog[];
}

function getWindowDays(period: AvencaStatsPeriod, todaySp: string, allDates: string[]): number {
  if (period === 'week') return 7;
  if (period === 'month') return 30;
  if (period === 'year') return 365;
  if (allDates.length === 0) return 1;
  const sorted = [...allDates].sort();
  const earliest = sorted[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(earliest) || !/^\d{4}-\d{2}-\d{2}$/.test(todaySp)) {
    return 30;
  }
  const [ey, em, ed] = earliest.split('-').map(Number);
  const [ty, tm, td] = todaySp.split('-').map(Number);
  const diff = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(ey, em - 1, ed)) / 86_400_000) + 1;
  return Math.max(1, diff);
}

export function computeAvencaStats(
  vitalityLogs: readonly AvencaVitalityLog[],
  routineLogs: readonly D1AvencaLog[],
  products: readonly AvencaProductFull[],
  period: AvencaStatsPeriod,
  todaySp: string
): AvencaStatsSummary {
  const allDates = [
    ...vitalityLogs.map((l) => l.loggedDate),
    ...routineLogs.map((l) => l.businessDate),
  ];

  const windowDays = getWindowDays(period, todaySp, allDates);
  const startDate =
    period === 'all' ? '0000-01-01' : addLogicalDays(todaySp, -(windowDays - 1));

  const filteredVitality = vitalityLogs.filter(
    (l) => l.loggedDate >= startDate && l.loggedDate <= todaySp
  );
  const filteredRoutine = routineLogs.filter(
    (l) => l.businessDate >= startDate && l.businessDate <= todaySp
  );

  const totalPoints = filteredVitality.reduce((sum, l) => sum + Number(l.points || 0), 0);
  const assistedSessions = filteredVitality.filter(
    (l) => l.actionType === 'morning_routine' || l.actionType === 'night_routine'
  ).length;
  const spfBoosts = filteredVitality.filter((l) => l.actionType === 'spf_boost').length;

  const activeDaySet = new Set<string>([
    ...filteredVitality.map((l) => l.loggedDate),
    ...filteredRoutine.map((l) => l.businessDate),
  ]);
  const activeDaysCount = activeDaySet.size;
  const adherencePct =
    activeDaysCount === 0
      ? 0
      : Math.min(100, Math.round((activeDaysCount / Math.max(1, windowDays)) * 100));

  // Build chart series (last 7 days for week, 14 days for month, or up to 12 recent buckets)
  const chartDays = period === 'week' ? 7 : period === 'month' ? 14 : 12;
  const series: AvencaStatsSeriesPoint[] = [];
  for (let i = chartDays - 1; i >= 0; i -= 1) {
    const d = addLogicalDays(todaySp, -i);
    const pts = filteredVitality
      .filter((l) => l.loggedDate === d)
      .reduce((sum, l) => sum + Number(l.points || 0), 0);
    const sess = filteredRoutine.filter((l) => l.businessDate === d).length;
    series.push({
      label: d.slice(8, 10) + '/' + d.slice(5, 7),
      date: d,
      points: pts,
      sessionsCount: sess,
    });
  }

  const topProducts: AvencaTopProductStat[] = products
    .filter((p) => p.status !== 'archived' && !p.quarantined && p.usageCount > 0)
    .sort((a, b) => b.usageCount - a.usageCount || a.name.localeCompare(b.name))
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      bottleStyle: p.bottleStyle,
      bottleTone: p.bottleTone,
      accentColor: p.accentColor,
      volume: p.volume,
      usageCount: p.usageCount,
    }));

  return {
    period,
    adherencePct,
    totalPoints,
    assistedSessions,
    spfBoosts,
    activeDaysCount,
    totalDaysInWindow: windowDays,
    series,
    topProducts,
    vitalityFeed: filteredVitality.slice(0, 20),
  };
}
