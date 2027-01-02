import type { UserAvailabilityStatus } from '../calendar/availabilityEngine';

export type BoardStatus = 'backlog' | 'todo' | 'in_progress' | 'done';

export interface RoundRobinResident {
  userId: string;
  displayName: string;
  availabilityStatus?: UserAvailabilityStatus;
}

export interface RoundRobinTaskSample {
  id: string;
  title: string;
  boardStatus: BoardStatus;
  weight: number;
  assignedToUserId: string | null;
  completedByUserId?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface RoundRobinCandidateScore {
  userId: string;
  displayName: string;
  score: number;
  openWeightScore: number;
  recentDoneWeightScore: number;
  repetitionPenalty: number;
  availabilityPenalty: number;
}

const STOPWORDS_PT = new Set([
  'para',
  'com',
  'sem',
  'dos',
  'das',
  'nos',
  'nas',
  'uma',
  'uns',
  'umas',
  'que',
  'por',
  'como',
  'mais',
  'casa',
  'fazer',
  'hoje',
  'amanha',
  'toda',
  'todo',
]);

export function extractSignificantWords(title: string): string[] {
  const normalized = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');

  const words = normalized
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOPWORDS_PT.has(w));

  return Array.from(new Set(words));
}

export function selectFairResident(input: {
  residents: readonly RoundRobinResident[];
  recentTasks: readonly RoundRobinTaskSample[];
  candidateTitle: string;
  now?: Date;
}): {
  selected: RoundRobinResident | null;
  ranking: RoundRobinCandidateScore[];
} {
  if (input.residents.length === 0) {
    return { selected: null, ranking: [] };
  }

  const nowMs = (input.now ?? new Date()).getTime();
  const thirtyDaysAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;
  const candidateWords = extractSignificantWords(input.candidateTitle);

  const ranking: RoundRobinCandidateScore[] = input.residents.map((resident) => {
    let openWeightScore = 0;
    let recentDoneWeightScore = 0;
    const residentWords = new Set<string>();

    for (const task of input.recentTasks) {
      const ownerId =
        task.boardStatus === 'done'
          ? task.completedByUserId || task.assignedToUserId
          : task.assignedToUserId;

      if (ownerId !== resident.userId) continue;

      const weight = Math.max(1, Math.min(5, Number(task.weight) || 2));

      if (task.boardStatus !== 'done') {
        openWeightScore += weight * 2;
        for (const w of extractSignificantWords(task.title)) {
          residentWords.add(w);
        }
      } else {
        const refIso = task.completedAt || task.createdAt;
        const refMs = Date.parse(refIso);
        if (!Number.isFinite(refMs) || refMs >= thirtyDaysAgoMs) {
          recentDoneWeightScore += weight * 1;
          for (const w of extractSignificantWords(task.title)) {
            residentWords.add(w);
          }
        }
      }
    }

    let sharedWordsCount = 0;
    for (const word of candidateWords) {
      if (residentWords.has(word)) {
        sharedWordsCount += 1;
      }
    }
    const repetitionPenalty = sharedWordsCount * 5;

    const availabilityPenalty =
      resident.availabilityStatus === 'away'
        ? 100
        : resident.availabilityStatus === 'busy'
          ? 8
          : 0;

    const score =
      openWeightScore + recentDoneWeightScore + repetitionPenalty + availabilityPenalty;

    return {
      userId: resident.userId,
      displayName: resident.displayName,
      score,
      openWeightScore,
      recentDoneWeightScore,
      repetitionPenalty,
      availabilityPenalty,
    };
  });

  ranking.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.displayName.localeCompare(b.displayName, 'pt-BR');
  });

  const winnerId = ranking[0]?.userId;
  const selected = input.residents.find((r) => r.userId === winnerId) ?? input.residents[0];

  return { selected, ranking };
}
