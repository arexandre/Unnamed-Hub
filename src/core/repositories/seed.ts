import { DEFAULT_DAILY_FLOOR, DEFAULT_DAILY_FULL_GOAL, DEFAULT_MODULE_WEIGHTS } from '../streak';
import { addLogicalDays, getLogicalDate } from '../time';
import type { HubState, LogicalDate, ModuleId } from '../types';

export const HUB_SCHEMA_VERSION = 1;

export const DEFAULT_ENABLED_MODULES: Record<ModuleId, boolean> = {
  companero: true,
  academia: true,
  leitura: true,
  avenca: true,
  inara: true,
  layers: true,
  financas: true,
};

function isoAt(logicalDate: LogicalDate, hourUtc = 15, minuteUtc = 0): string {
  const [y, m, d] = logicalDate.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, hourUtc, minuteUtc, 0)).toISOString();
}

export function createInitialSeed(referenceDate: Date = new Date()): HubState {
  const today = getLogicalDate(referenceDate, 0);
  const d1 = addLogicalDays(today, -1);
  const d2 = addLogicalDays(today, -2);
  const d3 = addLogicalDays(today, -3);
  const d4 = addLogicalDays(today, -4);
  const d5 = addLogicalDays(today, -5);
  const d6 = addLogicalDays(today, -6);

  const userId = 'usr_owner';

  return {
    schemaVersion: HUB_SCHEMA_VERSION,
    user: {
      id: userId,
      name: 'Alexandre',
      role: 'owner',
    },
    // Five consecutive qualified past days (d5..d1) => Streak 5, Shields 1/2.
    // Today starts at 1/4 pts (Compañero alone) to demonstrate the anti-fraud floor.
    seedStartDate: d5,
    closedDates: [d5, d4, d3, d2, d1],
    settings: {
      dailyFloor: DEFAULT_DAILY_FLOOR,
      dailyFullGoal: DEFAULT_DAILY_FULL_GOAL,
      simulatedDayOffset: 0,
      enabledModules: { ...DEFAULT_ENABLED_MODULES },
      moduleWeights: { ...DEFAULT_MODULE_WEIGHTS },
    },
    events: [
      // D-5 (7 pts)
      { id: 'ev_d5_aca', userId, moduleId: 'academia', logicalDate: d5, points: 3, label: 'Superiores', createdAt: isoAt(d5, 11, 20), sourceId: 'wk_d5' },
      { id: 'ev_d5_lei', userId, moduleId: 'leitura', logicalDate: d5, points: 2, label: '24 páginas', createdAt: isoAt(d5, 23, 10), sourceId: 'rd_d5' },
      { id: 'ev_d5_ave', userId, moduleId: 'avenca', logicalDate: d5, points: 2, label: 'Turno completo', createdAt: isoAt(d5, 12, 0), sourceId: `ave_${d5}` },

      // D-4 (5 pts)
      { id: 'ev_d4_lei', userId, moduleId: 'leitura', logicalDate: d4, points: 2, label: '20 min', createdAt: isoAt(d4, 22, 40), sourceId: 'rd_d4' },
      { id: 'ev_d4_ave', userId, moduleId: 'avenca', logicalDate: d4, points: 2, label: 'Turno completo', createdAt: isoAt(d4, 12, 10), sourceId: `ave_${d4}` },
      { id: 'ev_d4_cmp', userId, moduleId: 'companero', logicalDate: d4, points: 1, label: 'Almoço', createdAt: isoAt(d4, 15, 30), sourceId: 'ml_d4_1' },

      // D-3 (7 pts)
      { id: 'ev_d3_aca', userId, moduleId: 'academia', logicalDate: d3, points: 3, label: 'Inferiores', createdAt: isoAt(d3, 11, 5), sourceId: 'wk_d3' },
      { id: 'ev_d3_lay', userId, moduleId: 'layers', logicalDate: d3, points: 2, label: 'Aula concluída (simulada)', createdAt: isoAt(d3, 19, 15), sourceId: 'lay_d3' },
      { id: 'ev_d3_cmp', userId, moduleId: 'companero', logicalDate: d3, points: 1, label: 'Jantar', createdAt: isoAt(d3, 22, 5), sourceId: 'ml_d3_1' },
      { id: 'ev_d3_ina', userId, moduleId: 'inara', logicalDate: d3, points: 1, label: 'Retirar lixo reciclável', createdAt: isoAt(d3, 20, 0), sourceId: 'in_done_1' },

      // D-2 (6 pts)
      { id: 'ev_d2_aca', userId, moduleId: 'academia', logicalDate: d2, points: 3, label: 'Cardio', createdAt: isoAt(d2, 20, 30), sourceId: 'wk_d2' },
      { id: 'ev_d2_ave', userId, moduleId: 'avenca', logicalDate: d2, points: 2, label: 'Turno completo', createdAt: isoAt(d2, 11, 45), sourceId: `ave_${d2}` },
      { id: 'ev_d2_cmp', userId, moduleId: 'companero', logicalDate: d2, points: 1, label: 'Almoço', createdAt: isoAt(d2, 15, 25), sourceId: 'ml_d2_1' },

      // D-1 (8 pts)
      { id: 'ev_d1_aca', userId, moduleId: 'academia', logicalDate: d1, points: 3, label: 'Superiores', createdAt: isoAt(d1, 11, 15), sourceId: 'wk_d1' },
      { id: 'ev_d1_lei', userId, moduleId: 'leitura', logicalDate: d1, points: 2, label: '22 páginas', createdAt: isoAt(d1, 23, 0), sourceId: 'rd_d1' },
      { id: 'ev_d1_lay', userId, moduleId: 'layers', logicalDate: d1, points: 2, label: 'Aula concluída (simulada)', createdAt: isoAt(d1, 18, 50), sourceId: 'lay_d1' },
      { id: 'ev_d1_cmp', userId, moduleId: 'companero', logicalDate: d1, points: 1, label: 'Almoço', createdAt: isoAt(d1, 15, 40), sourceId: 'ml_d1_1' },

      // Today (1 pt so far — Compañero alone does NOT meet the 4 pt floor)
      { id: 'ev_today_cmp', userId, moduleId: 'companero', logicalDate: today, points: 1, label: 'Café da manhã', createdAt: isoAt(today, 11, 30), sourceId: 'ml_today_1' },
    ],
    goals: [
      {
        id: 'gl_aca_week',
        userId,
        title: 'Treinar 4x por semana',
        kind: 'frequency',
        moduleId: 'academia',
        period: 'week',
        target: 4,
        current: 0,
        unit: 'dias',
        completed: false,
        createdAt: isoAt(d6, 12, 0),
      },
      {
        id: 'gl_lei_week',
        userId,
        title: 'Ler 5 dias na semana',
        kind: 'frequency',
        moduleId: 'leitura',
        period: 'week',
        target: 5,
        current: 0,
        unit: 'dias',
        completed: false,
        createdAt: isoAt(d6, 12, 0),
      },
      {
        id: 'gl_ave_month',
        userId,
        title: 'Rotina diária no mês',
        kind: 'frequency',
        moduleId: 'avenca',
        period: 'month',
        target: 20,
        current: 0,
        unit: 'dias',
        completed: false,
        createdAt: isoAt(d6, 12, 0),
      },
      {
        id: 'gl_mil_books',
        userId,
        title: 'Concluir 12 livros no ano',
        kind: 'milestone',
        target: 12,
        current: 2,
        unit: 'livros',
        deadline: addLogicalDays(today, 180),
        completed: false,
        createdAt: isoAt(d6, 12, 0),
      },
      {
        id: 'gl_mil_emergency',
        userId,
        title: 'Reforçar reserva de emergência',
        kind: 'milestone',
        target: 6,
        current: 3,
        unit: 'meses',
        deadline: addLogicalDays(today, 120),
        completed: false,
        createdAt: isoAt(d6, 12, 0),
      },
    ],
    meals: [
      { id: 'ml_today_1', userId, logicalDate: today, mealLabel: 'Café da manhã', satiety: 2, note: 'Pão, ovos e café sem açúcar.', createdAt: isoAt(today, 11, 30) },
      { id: 'ml_d1_1', userId, logicalDate: d1, mealLabel: 'Almoço', satiety: 2, note: 'Prato feito equilibrado.', createdAt: isoAt(d1, 15, 40) },
      { id: 'ml_d1_2', userId, logicalDate: d1, mealLabel: 'Jantar', satiety: 3, note: 'Repeti um pouco mais que o necessário.', createdAt: isoAt(d1, 22, 15) },
      { id: 'ml_d2_1', userId, logicalDate: d2, mealLabel: 'Almoço', satiety: 2, note: '', createdAt: isoAt(d2, 15, 25) },
      { id: 'ml_d3_1', userId, logicalDate: d3, mealLabel: 'Jantar', satiety: 1, note: 'Refeição leve, acordei com fome.', createdAt: isoAt(d3, 22, 5) },
      { id: 'ml_d4_1', userId, logicalDate: d4, mealLabel: 'Almoço', satiety: 2, note: 'Boa saciedade até o fim da tarde.', createdAt: isoAt(d4, 15, 30) },
      { id: 'ml_d5_1', userId, logicalDate: d5, mealLabel: 'Jantar', satiety: 4, note: 'Comi rápido demais fora de casa.', createdAt: isoAt(d5, 22, 45) },
    ],
    workouts: [
      { id: 'wk_d1', userId, logicalDate: d1, type: 'Superiores', turn: 'Manhã', durationMinutes: 50, energy: 'Alta', note: 'Boa progressão no supino.', createdAt: isoAt(d1, 11, 15) },
      { id: 'wk_d2', userId, logicalDate: d2, type: 'Cardio', turn: 'Tarde', durationMinutes: 35, energy: 'Normal', note: 'Corrida leve na rua.', createdAt: isoAt(d2, 20, 30) },
      { id: 'wk_d3', userId, logicalDate: d3, type: 'Inferiores', turn: 'Manhã', durationMinutes: 55, energy: 'Normal', note: '', createdAt: isoAt(d3, 11, 5) },
      { id: 'wk_d5', userId, logicalDate: d5, type: 'Superiores', turn: 'Manhã', durationMinutes: 45, energy: 'Alta', note: 'Ritmo consistente.', createdAt: isoAt(d5, 11, 20) },
    ],
    books: [
      {
        id: 'bk_active',
        userId,
        title: 'A Lógica do Cisne Negro',
        author: 'Nassim Nicholas Taleb',
        totalPages: 432,
        currentPage: 164,
        status: 'reading',
        startedAt: addLogicalDays(today, -14),
      },
      {
        id: 'bk_done_1',
        userId,
        title: 'O Design do Dia a Dia',
        author: 'Don Norman',
        totalPages: 272,
        currentPage: 272,
        status: 'finished',
        startedAt: addLogicalDays(today, -45),
        finishedAt: addLogicalDays(today, -18),
      },
    ],
    readingLogs: [
      { id: 'rd_d1', userId, bookId: 'bk_active', bookTitle: 'A Lógica do Cisne Negro', logicalDate: d1, unit: 'pages', amount: 22, note: 'Capítulo sobre extremistão.', createdAt: isoAt(d1, 23, 0) },
      { id: 'rd_d4', userId, bookId: 'bk_active', bookTitle: 'A Lógica do Cisne Negro', logicalDate: d4, unit: 'minutes', amount: 20, note: 'Leitura antes de dormir.', createdAt: isoAt(d4, 22, 40) },
      { id: 'rd_d5', userId, bookId: 'bk_active', bookTitle: 'A Lógica do Cisne Negro', logicalDate: d5, unit: 'pages', amount: 24, note: '', createdAt: isoAt(d5, 23, 10) },
    ],
    avencaSteps: [
      { id: 'av_m1', turn: 'manha', title: 'Limpeza facial suave', order: 1 },
      { id: 'av_m2', turn: 'manha', title: 'Hidratante leve', order: 2 },
      { id: 'av_m3', turn: 'manha', title: 'Protetor solar FPS 50', order: 3 },
      { id: 'av_n1', turn: 'noite', title: 'Limpeza do rosto', order: 1 },
      { id: 'av_n2', turn: 'noite', title: 'Sérum ou ativo de uso', order: 2 },
      { id: 'av_n3', turn: 'noite', title: 'Hidratante noturno', order: 3 },
    ],
    avencaDays: {
      [d2]: { logicalDate: d2, checkedStepIds: ['av_m1', 'av_m2', 'av_m3'], completedTurns: ['manha'] },
      [d4]: { logicalDate: d4, checkedStepIds: ['av_m1', 'av_m2', 'av_m3'], completedTurns: ['manha'] },
      [d5]: { logicalDate: d5, checkedStepIds: ['av_m1', 'av_m2', 'av_m3'], completedTurns: ['manha'] },
    },
    inaraTasks: [
      { id: 'in_1', title: 'Trocar toalhas de rosto', recurrence: 'Semanal', assignee: 'Você', dueDate: today, completed: false, createdAt: isoAt(d3, 12, 0) },
      { id: 'in_2', title: 'Tirar o lixo da cozinha', recurrence: 'Diária', assignee: 'Morador', dueDate: today, completed: false, createdAt: isoAt(d1, 12, 0) },
      { id: 'in_3', title: 'Regar plantas da varanda', recurrence: 'Semanal', assignee: 'Morador', dueDate: addLogicalDays(today, 1), completed: false, createdAt: isoAt(d2, 12, 0) },
      { id: 'in_4', title: 'Repor filtro de café', recurrence: 'Pontual', assignee: 'Você', dueDate: d1, completed: false, createdAt: isoAt(d2, 18, 0) },
      { id: 'in_done_1', title: 'Retirar lixo reciclável', recurrence: 'Semanal', assignee: 'Você', dueDate: d3, completed: true, completedAt: isoAt(d3, 20, 0), completedLogicalDate: d3, createdAt: isoAt(d5, 10, 0) },
    ],
    layersLogs: [
      { id: 'lay_d1', userId, logicalDate: d1, title: 'Sessão de estudo registrada', durationMinutes: 35, createdAt: isoAt(d1, 18, 50) },
      { id: 'lay_d3', userId, logicalDate: d3, title: 'Sessão de estudo registrada', durationMinutes: 40, createdAt: isoAt(d3, 19, 15) },
    ],
    financeEntries: [
      { id: 'fin_1', userId, logicalDate: d1, type: 'expense', description: 'Mercado da semana', amount: 184.5, category: 'Alimentação', createdAt: isoAt(d1, 19, 0) },
      { id: 'fin_2', userId, logicalDate: d2, type: 'saving', description: 'Aporte mensal reserva', amount: 600, category: 'Reserva', createdAt: isoAt(d2, 14, 0) },
      { id: 'fin_3', userId, logicalDate: d3, type: 'expense', description: 'Farmácia', amount: 46.9, category: 'Saúde', createdAt: isoAt(d3, 17, 15) },
      { id: 'fin_4', userId, logicalDate: d4, type: 'expense', description: 'Transporte', amount: 32, category: 'Mobilidade', createdAt: isoAt(d4, 21, 0) },
    ],
    notificationLogs: [
      {
        id: 'ntf_seed_1',
        channel: 'telegram',
        subject: 'Prévia diária',
        body: `Hub — Resumo ${d1.slice(8, 10)}/${d1.slice(5, 7)}\nBateria: 8/7 pts (piso 4)\nStatus: Dia completo\nStreak: 5 dia(s) · Escudos: 1/2`,
        createdAt: isoAt(d1, 23, 30),
        logicalDate: d1,
        status: 'simulated',
      },
    ],
  };
}
