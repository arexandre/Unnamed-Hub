import { createId } from './id';
import { addLogicalDays, formatShortDate } from './time';
import type {
  HubState,
  InaraTask,
  LogicalDate,
  NotificationChannel,
  NotificationLogEntry,
  StreakSnapshot,
} from './types';

export interface NotificationPayload {
  channel: NotificationChannel;
  subject: string;
  body: string;
  logicalDate: LogicalDate;
}

export interface NotificationAdapter {
  readonly channel: NotificationChannel;
  readonly label: string;
  readonly enabled: boolean;
  readonly description: string;
  dispatch(payload: NotificationPayload): NotificationLogEntry;
}

export interface NotificationDispatcher {
  listAdapters(): NotificationAdapter[];
  send(payload: NotificationPayload): NotificationLogEntry;
}

const telegramAdapter: NotificationAdapter = {
  channel: 'telegram',
  label: 'Telegram (principal)',
  enabled: true,
  description: 'Simulação local. Em produção, dispara via Worker + Bot API.',
  dispatch(payload) {
    return {
      id: createId('ntf'),
      channel: 'telegram',
      subject: payload.subject,
      body: payload.body,
      createdAt: new Date().toISOString(),
      logicalDate: payload.logicalDate,
      status: 'simulated',
    };
  },
};

const emailAppsScriptAdapter: NotificationAdapter = {
  channel: 'email_apps_script',
  label: 'E-mail (Google Apps Script)',
  enabled: true,
  description: 'Simulação local do resumo semanal enviado por endpoint Apps Script.',
  dispatch(payload) {
    return {
      id: createId('ntf'),
      channel: 'email_apps_script',
      subject: payload.subject,
      body: payload.body,
      createdAt: new Date().toISOString(),
      logicalDate: payload.logicalDate,
      status: 'simulated',
    };
  },
};

/**
 * Disabled stub adapter for WhatsApp via Muse.
 * Future integration point: replace `enabled: false` and call the Muse webhook
 * once provider availability, pricing, and policy terms are validated.
 */
const whatsappMuseStubAdapter: NotificationAdapter = {
  channel: 'whatsapp_muse',
  label: 'WhatsApp (via Muse)',
  enabled: false,
  description: 'Adaptador reservado e desativado (integração opcional/incerta).',
  dispatch(payload) {
    return {
      id: createId('ntf'),
      channel: 'whatsapp_muse',
      subject: payload.subject,
      body: 'Envio desativado: adaptador WhatsApp/Muse ainda é um stub sem integração ativa.',
      createdAt: new Date().toISOString(),
      logicalDate: payload.logicalDate,
      status: 'disabled',
    };
  },
};

const ADAPTER_MAP: Record<NotificationChannel, NotificationAdapter> = {
  telegram: telegramAdapter,
  email_apps_script: emailAppsScriptAdapter,
  whatsapp_muse: whatsappMuseStubAdapter,
};

export const localNotificationDispatcher: NotificationDispatcher = {
  listAdapters() {
    return [telegramAdapter, emailAppsScriptAdapter, whatsappMuseStubAdapter];
  },
  send(payload) {
    return ADAPTER_MAP[payload.channel].dispatch(payload);
  },
};

export function buildInaraTelegramPreview(tasks: InaraTask[], logicalDate: LogicalDate): string {
  const pending = tasks.filter((t) => !t.completed);
  const dateLabel = formatShortDate(logicalDate);

  if (pending.length === 0) {
    return `Casa (${dateLabel})\nTudo em dia hoje. Nenhuma tarefa pendente.`;
  }

  const lines = pending.map((t) => {
    const dueFlag = t.dueDate < logicalDate ? ' [atrasada]' : '';
    return `- ${t.title} (${t.assignee}${dueFlag})`;
  });

  return `Casa — Pendências (${dateLabel})\n${lines.join('\n')}\n\nTotal: ${pending.length} pendente(s).`;
}

export function buildDailyTelegramSummary(
  state: HubState,
  streak: StreakSnapshot,
  logicalDate: LogicalDate
): string {
  const statusLabel =
    streak.todayStatus === 'completed'
      ? 'Dia completo'
      : streak.todayStatus === 'qualified'
      ? 'Piso atingido'
      : streak.todayStatus === 'shielded'
      ? 'Protegido por escudo'
      : streak.todayStatus === 'missed'
      ? 'Piso não atingido'
      : 'Em andamento';

  const pendingInara = state.inaraTasks.filter((t) => !t.completed).length;

  return [
    `Hub — Resumo ${formatShortDate(logicalDate)}`,
    `Bateria: ${streak.todayPoints}/${streak.dailyFullGoal} pts (piso ${streak.dailyFloor})`,
    `Status: ${statusLabel}`,
    `Streak: ${streak.currentStreak} dia(s) · Escudos: ${streak.shields}/${streak.maxShields}`,
    `Casa (Inara): ${pendingInara} pendência(s)`,
  ].join('\n');
}

export function buildWeeklyEmailSummary(
  state: HubState,
  streak: StreakSnapshot,
  logicalDate: LogicalDate
): string {
  const start = addLogicalDays(logicalDate, -6);
  const weekMeals = state.meals.filter((m) => m.logicalDate >= start && m.logicalDate <= logicalDate).length;
  const weekWorkouts = state.workouts.filter(
    (w) => w.logicalDate >= start && w.logicalDate <= logicalDate
  ).length;
  const weekReadingLogs = state.readingLogs.filter(
    (r) => r.logicalDate >= start && r.logicalDate <= logicalDate
  ).length;
  const completedDays = streak.recentDays.filter(
    (d) => d.status === 'completed' || d.status === 'qualified'
  ).length;
  const shieldedDays = streak.recentDays.filter((d) => d.status === 'shielded').length;

  return [
    `Resumo semanal do Hub (${formatShortDate(start)} a ${formatShortDate(logicalDate)})`,
    '',
    `Dias cumpridos: ${completedDays}/7`,
    `Escudos usados na semana: ${shieldedDays}`,
    `Streak atual: ${streak.currentStreak} dia(s) | Escudos disponíveis: ${streak.shields}/${streak.maxShields}`,
    '',
    `Registros:`,
    `- Treinos (Academia): ${weekWorkouts}`,
    `- Refeições (Compañero): ${weekMeals}`,
    `- Sessões de leitura: ${weekReadingLogs}`,
    `- Tarefas da casa pendentes: ${state.inaraTasks.filter((t) => !t.completed).length}`,
  ].join('\n');
}
