import type { AuthUser } from '../auth/types';
import { isModuleAllowedForUser } from '../auth/policies';
import {
  evaluateUserAvailability,
  type UserAvailabilityEvaluation,
} from '../calendar/availabilityEngine';
import { loadUserAvailabilityBundle } from '../db/calendarService';
import type { D1Database } from '../db/d1';
import { loadUserAllowedModules } from '../db/policiesService';
import { loadUserRules } from '../db/rulesService';
import {
  formatBRL,
  getUpcomingDueBills,
  type FinanceRecurringBillInput,
  type FinanceTransactionInput,
} from '../finances/money';
import { evaluateStreak } from '../streak';
import { addLogicalDays, getLogicalDate } from '../time';
import { formatSaoPauloHhmm } from '../timeWindows';
import type { HabitEvent, ModuleId } from '../types';
import type { AiFeatureKey } from './config';

export interface LiveAiContextBundle {
  logicalToday: string;
  nowHhmm: string;
  availability: UserAvailabilityEvaluation;
  prompt: string;
  systemInstruction: string;
  allowedModules: string[];
}

function trimMd(text: string, maxLen = 350): string {
  const compact = text.replace(/\n{3,}/g, '\n\n').trim();
  if (compact.length <= maxLen) return compact;
  return `${compact.slice(0, maxLen).trim()}…`;
}

export async function buildLiveAiContext(
  db: D1Database,
  user: AuthUser,
  featureKey: AiFeatureKey,
  now: Date = new Date()
): Promise<LiveAiContextBundle> {
  const logicalToday = getLogicalDate(now);
  const logicalTomorrow = addLogicalDays(logicalToday, 1);
  const weekStart = addLogicalDays(logicalToday, -6);
  const nowHhmm = formatSaoPauloHhmm(now);

  const [
    allowedModules,
    rulesLoaded,
    memRes,
    eventsRes,
    availabilityBundle,
    calEventsRes,
  ] = await Promise.all([
    loadUserAllowedModules(db, user.id),
    loadUserRules(db, user.id),
    db
      .prepare(
        `SELECT sector_key, title, tone_override, content_md
           FROM ai_memory_docs
          WHERE user_id = ?
          ORDER BY CASE WHEN sector_key = 'core_perfil' THEN 0 ELSE 1 END, sector_key ASC`
      )
      .bind(user.id)
      .all<{
        sector_key: string;
        title: string;
        tone_override: string;
        content_md: string;
      }>()
      .catch(() => ({ results: [] })),
    db
      .prepare(
        `SELECT id, user_id, module_id, action_type, logical_date, points, created_at
           FROM habit_events
          WHERE (user_id = ? OR scope = 'household')
            AND deleted_at IS NULL
            AND logical_date >= ?
          ORDER BY logical_date ASC`
      )
      .bind(user.id, addLogicalDays(logicalToday, -30))
      .all<{
        id: string;
        user_id: string;
        module_id: string;
        action_type: string;
        logical_date: string;
        points: number;
        created_at: string;
      }>()
      .catch(() => ({ results: [] })),
    loadUserAvailabilityBundle(db, user.id, logicalToday, logicalTomorrow),
    db
      .prepare(
        `SELECT title, event_date, start_time, category
           FROM calendar_events
          WHERE (user_id = ? OR (? = 1 AND is_household = 1))
            AND deleted_at IS NULL
            AND event_date >= ? AND event_date <= ?
          ORDER BY event_date ASC, start_time ASC
          LIMIT 12`
      )
      .bind(user.id, user.inHousehold ? 1 : 0, logicalToday, logicalTomorrow)
      .all<{
        title: string;
        event_date: string;
        start_time: string | null;
        category: string;
      }>()
      .catch(() => ({ results: [] })),
  ]);

  const availability = evaluateUserAvailability({
    nowDate: logicalToday,
    nowHhmm,
    schedules: availabilityBundle.schedules,
    timeOff: availabilityBundle.timeOff,
    busyEvents: availabilityBundle.busyEvents,
  });

  const canInara = user.inHousehold && isModuleAllowedForUser(allowedModules, 'inara');
  const canFinancas = isModuleAllowedForUser(allowedModules, 'financas');

  const [inaraPendingRes, financeBillsRes, financePaidRes] = await Promise.all([
    canInara
      ? db
          .prepare(
            `SELECT title, area, due_date, priority
               FROM inara_tasks
              WHERE deleted_at IS NULL
                AND status != 'done'
                AND (due_date IS NULL OR due_date <= ?)
              ORDER BY due_date ASC
              LIMIT 8`
          )
          .bind(logicalTomorrow)
          .all<{
            title: string;
            area: string;
            due_date: string | null;
            priority: string;
          }>()
          .catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    canFinancas
      ? db
          .prepare(
            `SELECT id, account_id, tx_type, title, category, amount_cents, due_day, is_household, split_count, is_active, notes
               FROM finance_recurring_bills
              WHERE user_id = ? AND is_active = 1 AND tx_type = 'expense'`
          )
          .bind(user.id)
          .all<{
            id: string;
            account_id: string | null;
            tx_type: 'income' | 'expense';
            title: string;
            category: string;
            amount_cents: number;
            due_day: number;
            is_household: number;
            split_count: number;
            is_active: number;
            notes: string;
          }>()
          .catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    canFinancas
      ? db
          .prepare(
            `SELECT id, account_id, tx_type, title, category, amount_cents, tx_date, status, is_household, split_count, recurring_bill_id, notes
               FROM finance_transactions
              WHERE user_id = ?
                AND deleted_at IS NULL
                AND recurring_bill_id IS NOT NULL
                AND tx_date >= ?`
          )
          .bind(user.id, `${logicalToday.slice(0, 7)}-01`)
          .all<{
            id: string;
            account_id: string;
            tx_type: 'income' | 'expense' | 'transfer';
            title: string;
            category: string;
            amount_cents: number;
            tx_date: string;
            status: 'paid' | 'pending';
            is_household: number;
            split_count: number;
            recurring_bill_id: string | null;
            notes: string;
          }>()
          .catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
  ]);

  const habitEvents: HabitEvent[] = (eventsRes.results ?? []).map((r) => ({
    id: r.id,
    userId: r.user_id,
    moduleId: r.module_id as ModuleId,
    actionType: r.action_type,
    logicalDate: r.logical_date,
    points: Number(r.points ?? 0),
    label: r.action_type,
    createdAt: r.created_at,
  }));

  const streakRules = rulesLoaded.streakRules;
  const streakSnap = evaluateStreak({
    events: habitEvents,
    settings: {
      dailyFloor: streakRules.floorPoints,
      dailyFullGoal: streakRules.idealPoints,
      simulatedDayOffset: 0,
      enabledModules: {
        companero: isModuleAllowedForUser(allowedModules, 'companero'),
        academia: isModuleAllowedForUser(allowedModules, 'academia'),
        leitura: isModuleAllowedForUser(allowedModules, 'leitura'),
        avenca: isModuleAllowedForUser(allowedModules, 'avenca'),
        inara: canInara,
        layers: isModuleAllowedForUser(allowedModules, 'layers'),
        financas: canFinancas,
      },
      moduleWeights: {
        companero: 1,
        academia: 3,
        leitura: 2,
        avenca: 2,
        inara: 2,
        layers: 2,
        financas: 0,
      },
    },
    logicalToday,
    closedDates: [],
    seedStartDate: weekStart,
    historyDays: 7,
  });

  const last7 = streakSnap.recentDays.map(
    (d) => `${d.logicalDate}:${d.points}pts(${d.status})`
  );
  const starDays7 = streakSnap.recentDays.filter(
    (d) => d.points >= streakRules.idealPoints
  ).length;

  const memoryLines = (memRes.results ?? []).map(
    (m) =>
      `[${m.title}${m.tone_override ? ` | tom: ${m.tone_override}` : ''}] ${trimMd(
        m.content_md,
        280
      )}`
  );

  const billInputs: FinanceRecurringBillInput[] = (financeBillsRes.results ?? []).map((b) => ({
    id: b.id,
    accountId: b.account_id,
    txType: b.tx_type,
    title: b.title,
    category: b.category,
    amountCents: Number(b.amount_cents ?? 0),
    dueDay: Number(b.due_day),
    isHousehold: b.is_household === 1,
    splitCount: Number(b.split_count ?? 1),
    isActive: b.is_active === 1,
    notes: b.notes ?? '',
  }));

  const paidTxInputs: FinanceTransactionInput[] = (financePaidRes.results ?? []).map((t) => ({
    id: t.id,
    accountId: t.account_id,
    txType: t.tx_type,
    title: t.title,
    category: t.category,
    amountCents: Number(t.amount_cents ?? 0),
    txDate: t.tx_date,
    status: t.status,
    isHousehold: t.is_household === 1,
    splitCount: Number(t.split_count ?? 1),
    recurringBillId: t.recurring_bill_id,
    notes: t.notes ?? '',
  }));

  const upcomingBills = canFinancas
    ? getUpcomingDueBills(billInputs, paidTxInputs, logicalToday, 3)
    : [];

  const availabilityBlocked =
    availability.status === 'sleeping' ||
    availability.status === 'working' ||
    availability.status === 'away';

  const agendaLines = (calEventsRes.results ?? []).map(
    (ev) => `${ev.event_date}${ev.start_time ? ` ${ev.start_time}` : ''}: ${ev.title} (${ev.category})`
  );

  const inaraLines = (inaraPendingRes.results ?? []).map(
    (t) => `${t.title} [${t.area}${t.due_date ? ` · vence ${t.due_date}` : ''}]`
  );

  const financeLines = upcomingBills.map(
    (b) => `${b.title}: ${formatBRL(b.amountCents)} (vence ${b.dueDate})`
  );

  const taskInstruction =
    featureKey === 'weekly_review'
      ? 'Faça uma revisão semanal clara identificando consistência, riscos de queda e 2 a 4 ajustes práticos.'
      : featureKey === 'heartbeat'
      ? 'Gere uma checagem breve e proativa respeitando a disponibilidade atual. No máximo 2 sugestões.'
      : 'Gere um briefing curto e direto do dia atual com 2 a 3 sugestões realistas e acionáveis.';

  const systemInstruction = [
    'Você é o assistente editorial do Unnamed Hub.',
    'Responda SEMPRE em português do Brasil, tom calmo, prático e sem clichês motivacionais.',
    'REGRA OBRIGATÓRIA DE DISPONIBILIDADE: NUNCA sugira tarefas domésticas (inara) nem execução imediata de hábitos pessoais (academia, companero, avenca, leitura) se o status atual for sleeping, working ou away (sleep, work ou vacation_away). Nesses casos, foque apenas em planejamento futuro, resumo passivo ou alertas financeiros.',
    'Retorne ESTRITAMENTE JSON válido no formato:',
    '{"headline":"string curta","summary":"parágrafo conciso (até 3 frases)","suggestions":[{"title":"string","moduleKey":"academia|leitura|companero|avenca|inara|financas|metas|calendario|geral","rationale":"motivo curto","actionKind":"none|create_inara_task|create_calendar_event|mark_done","actionPayload":{"title":"string","dueDate":"YYYY-MM-DD","eventDate":"YYYY-MM-DD","startTime":"HH:MM"}}]}',
    taskInstruction,
  ].join('\n');

  const prompt = [
    `Data lógica hoje: ${logicalToday} | Hora SP: ${nowHhmm} | Usuário: ${user.displayName}`,
    `Módulos liberados: ${allowedModules.join(', ')}`,
    `DISPONIBILIDADE ATUAL: status=${availability.status} | label="${availability.label}" | alertsAllowed=${availability.alertsAllowed} | BLOQUEADO_PARA_HABITOS_E_CASA=${availabilityBlocked}`,
    `OFENSIVA: atual=${streakSnap.currentStreak}d | piso=${streakRules.floorPoints}pts | ideal=${streakRules.idealPoints}pts | Dias Estrela(7d)=${starDays7} | escudos=${streakSnap.shields}/${streakRules.maxShields}`,
    `ÚLTIMOS 7 DIAS: ${last7.join(', ') || 'sem registros'}`,
    `AGENDA HOJE/AMANHÃ: ${agendaLines.join(' ; ') || 'nenhum compromisso'}`,
    canInara
      ? `INARA PENDENTES/ATRASADAS: ${inaraLines.join(' ; ') || 'nenhuma'}`
      : 'INARA: não vinculada',
    canFinancas
      ? `FINANÇAS VENCENDO EM 3 DIAS: ${financeLines.join(' ; ') || 'nenhuma conta fixa pendente'}`
      : 'FINANÇAS: desabilitado',
    memoryLines.length > 0 ? `MEMÓRIA PESSOAL:\n${memoryLines.join('\n')}` : 'MEMÓRIA PESSOAL: vazia',
  ].join('\n');

  return {
    logicalToday,
    nowHhmm,
    availability,
    prompt,
    systemInstruction,
    allowedModules,
  };
}
