export type HouseScoreBand = 'impecavel' | 'em_ordem' | 'atencao' | 'acumulando';

export interface HouseScoreSubcategory {
  key: 'tasks' | 'auto_tasks' | 'shopping' | 'finances';
  label: string;
  score: number;
  reason: string;
}

export interface HouseScoreResult {
  score: number;
  band: HouseScoreBand;
  bandLabel: string;
  subcategories: HouseScoreSubcategory[];
}

export interface HouseScoreInput {
  todayIso: string;
  tasks: Array<{
    boardStatus: 'backlog' | 'todo' | 'in_progress' | 'done';
    dueDate: string | null;
  }>;
  autoTaskRules: Array<{
    isActive: boolean;
    lastGeneratedDate: string | null;
  }>;
  shopping: Array<{
    isChecked: boolean;
    urgency: 'Alta' | 'Normal' | 'Baixa';
  }>;
  totalPendingExpensesCents: number;
  pendingExpensesCount: number;
  completedAutoTasksThisWeek?: number;
  expectedAutoTasksThisWeek?: number;
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function resolveHouseScoreBand(score: number): {
  band: HouseScoreBand;
  bandLabel: string;
} {
  if (score >= 90) return { band: 'impecavel', bandLabel: 'Impecável' };
  if (score >= 75) return { band: 'em_ordem', bandLabel: 'Em ordem' };
  if (score >= 50) return { band: 'atencao', bandLabel: 'Atenção' };
  return { band: 'acumulando', bandLabel: 'Acumulando' };
}

export function computeHouseScore(input: HouseScoreInput): HouseScoreResult {
  const { todayIso } = input;

  // 1) Rotina & Tarefas
  const openTasks = input.tasks.filter((t) => t.boardStatus !== 'done');
  const overdueTasks = openTasks.filter((t) => t.dueDate && t.dueDate < todayIso);
  const doneTasks = input.tasks.filter((t) => t.boardStatus === 'done');
  let tasksScore = 100;
  let tasksReason = 'Tudo em dia nas tarefas da casa.';

  if (input.tasks.length === 0) {
    tasksScore = 95;
    tasksReason = 'Sem pendências abertas no quadro.';
  } else {
    const overduePenalty = overdueTasks.length * 18;
    const openPenalty = Math.max(0, openTasks.length - overdueTasks.length) * 6;
    const doneBonus = Math.min(12, doneTasks.length * 2);
    tasksScore = clampScore(100 - overduePenalty - openPenalty + doneBonus);
    if (overdueTasks.length > 0) {
      tasksReason = `${overdueTasks.length} tarefa(s) atrasada(s) e ${openTasks.length} aberta(s).`;
    } else if (openTasks.length > 0) {
      tasksReason = `${openTasks.length} tarefa(s) em andamento, nenhuma atrasada.`;
    } else {
      tasksReason = `${doneTasks.length} tarefa(s) concluída(s) — quadro zerado!`;
    }
  }

  // 2) Rotinas Automáticas
  const activeRules = input.autoTaskRules.filter((r) => r.isActive);
  let autoScore = 90;
  let autoReason = 'Nenhuma rotina automática ativa configurada ainda.';
  if (
    typeof input.expectedAutoTasksThisWeek === 'number' &&
    input.expectedAutoTasksThisWeek > 0
  ) {
    const completed = Math.max(0, input.completedAutoTasksThisWeek ?? 0);
    autoScore = clampScore((completed / input.expectedAutoTasksThisWeek) * 100);
    autoReason = `${completed} de ${input.expectedAutoTasksThisWeek} rotinas da semana concluídas.`;
  } else if (activeRules.length > 0) {
    const syncedToday = activeRules.filter((r) => r.lastGeneratedDate === todayIso).length;
    const ratio = syncedToday / activeRules.length;
    // Blend active setup + overdue check so active rules reflect weekly adherence
    const base = 75 + Math.round(ratio * 25) - Math.min(35, overdueTasks.length * 10);
    autoScore = clampScore(base);
    autoReason =
      overdueTasks.length > 0
        ? `${activeRules.length} rotina(s) ativa(s), com ${overdueTasks.length} pendência(s) atrasada(s).`
        : `${activeRules.length} rotina(s) automática(s) rodando em dia.`;
  }

  // 3) Compras & Abastecimento
  const pendingShopping = input.shopping.filter((s) => !s.isChecked);
  const highUrgency = pendingShopping.filter((s) => s.urgency === 'Alta');
  let shoppingScore = 100;
  let shoppingReason = 'Lista de compras sob controle.';
  if (pendingShopping.length === 0) {
    shoppingScore = 100;
    shoppingReason = 'Lista de compras zerada.';
  } else {
    shoppingScore = clampScore(
      100 - highUrgency.length * 20 - Math.max(0, pendingShopping.length - highUrgency.length) * 3
    );
    if (highUrgency.length > 0) {
      shoppingReason = `${highUrgency.length} item(ns) urgente(s) e ${pendingShopping.length} no total.`;
    } else {
      shoppingReason = `${pendingShopping.length} item(ns) na lista, sem urgências críticas.`;
    }
  }

  // 4) Finanças da Casa
  const pendingCents = Math.max(0, Math.round(input.totalPendingExpensesCents || 0));
  const pendingCount = Math.max(0, Math.round(input.pendingExpensesCount || 0));
  let financesScore = 100;
  let financesReason = 'Contas da casa equilibradas e sem pendências.';
  if (pendingCents === 0 && pendingCount === 0) {
    financesScore = 100;
    financesReason = 'Tudo acertado entre os moradores.';
  } else {
    const countPenalty = Math.min(35, pendingCount * 5);
    const valuePenalty = Math.min(45, Math.floor(pendingCents / 25000) * 8);
    financesScore = clampScore(100 - countPenalty - valuePenalty);
    const brl = (pendingCents / 100).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    });
    financesReason = `${pendingCount} lançamento(s) aguardando acerto (${brl}).`;
  }

  const subcategories: HouseScoreSubcategory[] = [
    { key: 'tasks', label: 'Rotina & Tarefas', score: tasksScore, reason: tasksReason },
    { key: 'auto_tasks', label: 'Rotinas Automáticas', score: autoScore, reason: autoReason },
    { key: 'shopping', label: 'Compras & Abastecimento', score: shoppingScore, reason: shoppingReason },
    { key: 'finances', label: 'Finanças da Casa', score: financesScore, reason: financesReason },
  ];

  // Weighted average: Tasks 35%, Auto Tasks 20%, Shopping 20%, Finances 25%
  const overall = clampScore(
    tasksScore * 0.35 + autoScore * 0.2 + shoppingScore * 0.2 + financesScore * 0.25
  );
  const { band, bandLabel } = resolveHouseScoreBand(overall);

  return {
    score: overall,
    band,
    bandLabel,
    subcategories,
  };
}

export function formatHouseScoreTelegramMessage(score: HouseScoreResult): string {
  const emoji =
    score.band === 'impecavel'
      ? '🌟'
      : score.band === 'em_ordem'
        ? '✅'
        : score.band === 'atencao'
          ? '⚠️'
          : '🔥';

  const lines = score.subcategories.map(
    (s) => `• ${s.label}: ${s.score}% — ${s.reason}`
  );

  return [
    `${emoji} Pontuação da Casa: ${score.score}% (${score.bandLabel})`,
    '',
    ...lines,
  ].join('\n');
}
