import { createId } from '../id';
import { fetchWeatherForCity } from '../avenca/weather';
import { executeTrackedGeminiCall } from '../ai/geminiClient';
import type { UserAvailabilityStatus } from '../calendar/availabilityEngine';
import { loadHouseholdAvailability } from '../db/calendarService';
import type { D1Database, WorkerEnv } from '../db/d1';
import { getLogicalDate } from '../time';
import { formatSaoPauloHhmm } from '../timeWindows';
import { writeInaraBotLog } from './botLogs';
import { getHolidayForDate, getUpcomingHolidays } from './holidays';
import {
  ensureDefaultRoutines,
  getOrInitHouseSettings,
  listHouseExpensesAndSettlement,
  listInaraTasksV2,
} from './inaraRepo';
import { listEvaluatedRecipes, listPantryItems } from './pantryRecipesRepo';
import { formatCentsToBrl } from './settlement';
import { sendTelegramMessage } from './telegramClient';
import {
  isRoutineDueForSchedule,
  shouldSendProactiveToStatus,
  type InaraRoutineKey,
} from './telegramGuards';

export { shouldSendProactiveToStatus, type InaraRoutineKey };

interface LinkedResidentTarget {
  userId: string;
  displayName: string;
  telegramChatId: string;
  aiEnabled: boolean;
  aiDailyLimit: number;
  availabilityStatus: UserAvailabilityStatus;
}

async function loadLinkedResidentTargets(
  db: D1Database,
  todayIso: string,
  nowHhmm: string
): Promise<LinkedResidentTarget[]> {
  const [rows, availability] = await Promise.all([
    db
      .prepare(
        `SELECT u.id AS user_id, u.display_name, u.ai_enabled, u.ai_daily_limit,
                s.telegram_chat_id
           FROM inara_resident_stats s
           JOIN users u ON u.id = s.user_id
           LEFT JOIN auth_users au ON au.id = u.id
          WHERE s.telegram_chat_id IS NOT NULL
            AND s.telegram_chat_id != ''
            AND u.in_household = 1
            AND u.role != 'admin'
            AND (au.id IS NULL OR au.is_active = 1)`
      )
      .all<{
        user_id: string;
        display_name: string;
        ai_enabled: number;
        ai_daily_limit: number;
        telegram_chat_id: string;
      }>(),
    loadHouseholdAvailability(db, todayIso, nowHhmm).catch(() => []),
  ]);

  const availMap = new Map(availability.map((a) => [a.userId, a.availability.status]));
  return (rows.results ?? []).map((r) => ({
    userId: r.user_id,
    displayName: r.display_name,
    telegramChatId: r.telegram_chat_id,
    aiEnabled: r.ai_enabled === 1,
    aiDailyLimit: Number(r.ai_daily_limit ?? 25),
    availabilityStatus: availMap.get(r.user_id) ?? 'available',
  }));
}

function isRoutineDueNow(input: {
  routineKey: string;
  scheduleHhmm: string | null;
  daysOfWeekJson: string;
  lastRunDate: string | null;
  lastRunAt: string | null;
  todayIso: string;
  nowHhmm: string;
  nowMs: number;
  idleTimeMin: number;
}): boolean {
  let days = [0, 1, 2, 3, 4, 5, 6];
  try {
    const parsed = JSON.parse(input.daysOfWeekJson);
    if (Array.isArray(parsed)) days = parsed;
  } catch {
    // default
  }

  const weekday = new Date(`${input.todayIso}T12:00:00.000Z`).getUTCDay();
  if (!days.includes(weekday)) return false;

  if (input.routineKey === 'ociosidade') {
    if (input.lastRunAt) {
      const lastMs = Date.parse(input.lastRunAt);
      if (Number.isFinite(lastMs) && input.nowMs - lastMs < input.idleTimeMin * 60_000) {
        return false;
      }
    }
    return true;
  }

  if (input.lastRunDate === input.todayIso) return false;
  if (!input.scheduleHhmm) return false;
  return input.nowHhmm >= input.scheduleHhmm;
}

export async function runSingleInaraRoutine(
  env: WorkerEnv,
  routineKey: InaraRoutineKey,
  options?: { force?: boolean; now?: Date }
): Promise<{ ok: boolean; status: string; summary: string }> {
  const db = env.DB;
  if (!db) {
    return { ok: false, status: 'skipped_no_db', summary: 'D1 ausente.' };
  }

  await ensureDefaultRoutines(db);
  const now = options?.now ?? new Date();
  const nowIso = now.toISOString();
  const todayIso = getLogicalDate(now);
  const nowHhmm = formatSaoPauloHhmm(now);
  const token =
    typeof env.TELEGRAM_BOT_TOKEN === 'string' ? env.TELEGRAM_BOT_TOKEN.trim() : '';

  if (routineKey === 'garbage_collector') {
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000).toISOString();

    await db.batch([
      db
        .prepare(
          `UPDATE inara_pending_actions
              SET status = 'expired', resolved_at = ?
            WHERE status = 'pending' AND expires_at <= ?`
        )
        .bind(nowIso, nowIso),
      db
        .prepare(`DELETE FROM inara_tg_updates WHERE received_at < ?`)
        .bind(sevenDaysAgo),
      db
        .prepare(`DELETE FROM inara_bot_logs WHERE created_at < ?`)
        .bind(thirtyDaysAgo),
      db
        .prepare(
          `UPDATE inara_routines SET last_run_date = ?, last_run_at = ?, updated_at = ? WHERE routine_key = 'garbage_collector'`
        )
        .bind(todayIso, nowIso, nowIso),
    ]);

    return { ok: true, status: 'ok', summary: 'Garbage collector executado.' };
  }

  if (routineKey === 'bom_dia') {
    const threeDaysAgo = new Date(now.getTime() - 3 * 86_400_000).toISOString();
    await db
      .prepare(
        `UPDATE inara_task_meta
            SET is_archived = 1, updated_at = ?
          WHERE board_status = 'done' AND is_archived = 0 AND updated_at < ?`
      )
      .bind(nowIso, threeDaysAgo)
      .run();

    const [weather, tasks, eventsRes, targets] = await Promise.all([
      fetchWeatherForCity({ city: 'Araguari' }),
      listInaraTasksV2(db, { includeArchived: false }),
      db
        .prepare(
          `SELECT title, start_time FROM calendar_events
            WHERE is_household = 1 AND deleted_at IS NULL AND event_date = ?
            ORDER BY start_time ASC`
        )
        .bind(todayIso)
        .all<{ title: string; start_time: string | null }>(),
      loadLinkedResidentTargets(db, todayIso, nowHhmm),
    ]);

    const holidayToday = getHolidayForDate(todayIso);
    const upcomingHolidays = getUpcomingHolidays(todayIso, 7);
    const openDueToday = tasks.filter(
      (t) => t.boardStatus !== 'done' && t.dueDate && t.dueDate <= todayIso
    );
    const eventsToday = eventsRes.results ?? [];

    const weatherSummary = `${weather.city}: ${Math.round(weather.temperatureC)}°C, umidade ${Math.round(weather.humidityPct)}%, UV ${Math.round(weather.uvIndex)}`;

    const promptFacts = [
      `Data: ${todayIso}`,
      `Clima: ${weatherSummary}`,
      holidayToday ? `Feriado hoje: ${holidayToday.name}` : '',
      upcomingHolidays.length > 0
        ? `Próximos feriados: ${upcomingHolidays.map((h) => `${h.date} ${h.name}`).join(', ')}`
        : '',
      openDueToday.length > 0
        ? `Tarefas vencendo/atrasadas: ${openDueToday.map((t) => `#${String(t.seqId).padStart(4, '0')} ${t.title} (${t.assignedToName || 'casa'})`).join('; ')}`
        : 'Nenhuma tarefa vencendo hoje.',
      eventsToday.length > 0
        ? `Eventos da casa hoje: ${eventsToday.map((e) => `${e.start_time || 'dia todo'} ${e.title}`).join('; ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    let journalContent = `☀️ Bom dia, casa!\n\n🌤️ ${weatherSummary}\n${
      openDueToday.length > 0
        ? `\n📋 Tarefas de hoje:\n${openDueToday.map((t) => `• #${String(t.seqId).padStart(4, '0')} ${t.title} (${t.assignedToName || 'casa'})`).join('\n')}`
        : '\n✅ Nenhuma tarefa vencendo hoje.'
    }`;

    const aiSponsor = targets.find((t) => t.aiEnabled);
    if (aiSponsor) {
      try {
        const gen = await executeTrackedGeminiCall({
          db,
          user: {
            id: aiSponsor.userId,
            aiEnabled: aiSponsor.aiEnabled,
            aiDailyLimit: aiSponsor.aiDailyLimit,
          },
          featureKey: 'inara_journal',
          prompt: `Escreva o "Jornal da Casa / Bom Dia" curto, caloroso e organizado em português do Brasil (sem markdown quebrado) com base nestes fatos:\n\n${promptFacts}`,
          systemInstruction:
            'Você é Inara, assistente doméstica. Escreva um resumo matinal humano, objetivo e agradável em no máximo 900 caracteres.',
          tier: 'lite',
          temperature: 0.5,
          overrideEnv: env as unknown as Record<string, unknown>,
          now,
        });
        if (gen.text.trim()) {
          journalContent = gen.text.trim();
        }
      } catch {
        // Keep deterministic fallback journalContent
      }
    }

    await db.batch([
      db
        .prepare(
          `INSERT INTO inara_daily_journal (id, journal_date, content, weather_summary, created_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(journal_date) DO UPDATE SET
             content = excluded.content,
             weather_summary = excluded.weather_summary`
        )
        .bind(createId('idj'), todayIso, journalContent, weatherSummary, nowIso),
      db
        .prepare(
          `UPDATE inara_routines SET last_run_date = ?, last_run_at = ?, updated_at = ? WHERE routine_key = 'bom_dia'`
        )
        .bind(todayIso, nowIso, nowIso),
    ]);

    let sentCount = 0;
    if (token) {
      for (const t of targets) {
        if (!shouldSendProactiveToStatus('bom_dia', t.availabilityStatus)) continue;
        const r = await sendTelegramMessage({ token, chatId: t.telegramChatId, text: journalContent, db });
        if (r.ok) sentCount += 1;
      }
    }

    return {
      ok: true,
      status: 'ok',
      summary: `Bom Dia gerado e enviado para ${sentCount} morador(es).`,
    };
  }

  if (routineKey === 'ociosidade') {
    const settings = await getOrInitHouseSettings(db);
    const lastUserMsg = await db
      .prepare(
        `SELECT created_at FROM inara_chat_history WHERE role = 'user' ORDER BY created_at DESC LIMIT 1`
      )
      .first<{ created_at: string }>();

    if (!options?.force && lastUserMsg) {
      const elapsedMin = (now.getTime() - Date.parse(lastUserMsg.created_at)) / 60_000;
      if (elapsedMin < settings.idleTimeMin) {
        return { ok: true, status: 'skipped_recent', summary: 'Casa ativa recentemente.' };
      }
    }

    const targets = await loadLinkedResidentTargets(db, todayIso, nowHhmm);
    const availableTargets = targets.filter((t) =>
      shouldSendProactiveToStatus('ociosidade', t.availabilityStatus)
    );

    if (availableTargets.length === 0) {
      return {
        ok: true,
        status: 'skipped_availability',
        summary: 'Nenhum morador disponível (sleeping/working/away).',
      };
    }

    const tasks = await listInaraTasksV2(db, { includeArchived: false });
    const openCount = tasks.filter((t) => t.boardStatus !== 'done').length;
    const msgText =
      openCount > 0
        ? `🏠 Passando para lembrar com carinho: temos ${openCount} tarefa(s) aberta(s) na casa. Se precisar reorganizar algo, é só me chamar!`
        : `🏠 Tudo tranquilo na casa! Se quiser registrar compras ou tarefas, estou por aqui.`;

    let sent = 0;
    if (token) {
      for (const t of availableTargets) {
        const r = await sendTelegramMessage({ token, chatId: t.telegramChatId, text: msgText, db });
        if (r.ok) sent += 1;
      }
    }

    await db
      .prepare(
        `UPDATE inara_routines SET last_run_date = ?, last_run_at = ?, updated_at = ? WHERE routine_key = 'ociosidade'`
      )
      .bind(todayIso, nowIso, nowIso)
      .run();

    return { ok: true, status: 'ok', summary: `Ociosidade enviada para ${sent} morador(es).` };
  }

  if (routineKey === 'cobranca') {
    const [{ settlement }, targets] = await Promise.all([
      listHouseExpensesAndSettlement(db),
      loadLinkedResidentTargets(db, todayIso, nowHhmm),
    ]);

    await db
      .prepare(
        `UPDATE inara_routines SET last_run_date = ?, last_run_at = ?, updated_at = ? WHERE routine_key = 'cobranca'`
      )
      .bind(todayIso, nowIso, nowIso)
      .run();

    if (settlement.transfers.length === 0) {
      return { ok: true, status: 'ok', summary: 'Nenhum saldo pendente para cobrança.' };
    }

    const summaryText = [
      `💸 Lembrete gentil do Acerto da Casa (Pendente: ${formatCentsToBrl(settlement.totalPendingCents)})`,
      '',
      ...settlement.transfers.map(
        (t) => `• ${t.fromName} ➡️ ${t.toName}: ${formatCentsToBrl(t.amountCents)}`
      ),
    ].join('\n');

    let sent = 0;
    if (token) {
      for (const t of targets) {
        if (!shouldSendProactiveToStatus('cobranca', t.availabilityStatus)) continue;
        const r = await sendTelegramMessage({ token, chatId: t.telegramChatId, text: summaryText, db });
        if (r.ok) sent += 1;
      }
    }

    return { ok: true, status: 'ok', summary: `Resumo de acerto enviado para ${sent} morador(es).` };
  }

  if (routineKey === 'boa_noite') {
    const targets = await loadLinkedResidentTargets(db, todayIso, nowHhmm);
    const msgText =
      '🌙 Boa noite, pessoal! Hora de desacelerar. Se lembrou de algum item para comprar amanhã, me mande aqui antes de dormir.';

    let sent = 0;
    if (token) {
      for (const t of targets) {
        if (!shouldSendProactiveToStatus('boa_noite', t.availabilityStatus)) continue;
        const r = await sendTelegramMessage({ token, chatId: t.telegramChatId, text: msgText, db });
        if (r.ok) sent += 1;
      }
    }

    await db
      .prepare(
        `UPDATE inara_routines SET last_run_date = ?, last_run_at = ?, updated_at = ? WHERE routine_key = 'boa_noite'`
      )
      .bind(todayIso, nowIso, nowIso)
      .run();

    return { ok: true, status: 'ok', summary: `Boa noite enviado para ${sent} morador(es).` };
  }

  if (routineKey === 'despensa_alertas') {
    const [pantry, recipes, targets] = await Promise.all([
      listPantryItems(db, todayIso),
      listEvaluatedRecipes(db, todayIso, 1),
      loadLinkedResidentTargets(db, todayIso, nowHhmm),
    ]);

    await db
      .prepare(
        `UPDATE inara_routines SET last_run_date = ?, last_run_at = ?, updated_at = ? WHERE routine_key = 'despensa_alertas'`
      )
      .bind(todayIso, nowIso, nowIso)
      .run();

    const alerts = pantry.filter(
      (i) => i.status === 'expired' || i.status === 'expiring_soon' || i.status === 'low_stock'
    );
    if (alerts.length === 0) {
      return { ok: true, status: 'ok', summary: 'Despensa em dia, nenhum alerta.' };
    }

    const lines = alerts.slice(0, 15).map((i) => {
      if (i.status === 'expired') return `🔴 ${i.name} — VENCIDO`;
      if (i.status === 'expiring_soon') return `🟡 ${i.name} — vence em ${i.daysUntilExpiry}d`;
      return `🟠 ${i.name} — estoque baixo (${i.quantity} ${i.unit})`;
    });

    const expiringRecipes = recipes.filter((r) => r.usesExpiringItem).slice(0, 3);
    const recipeHint =
      expiringRecipes.length > 0
        ? `\n\n🍳 Receitas que aproveitam itens vencendo:\n${expiringRecipes.map((r) => `• ${r.title}`).join('\n')}`
        : '';

    const msgText = `🥫 Alertas da Despensa (${alerts.length}):\n\n${lines.join('\n')}${recipeHint}`;

    let sent = 0;
    if (token) {
      for (const t of targets) {
        if (!shouldSendProactiveToStatus('despensa_alertas', t.availabilityStatus)) continue;
        const r = await sendTelegramMessage({ token, chatId: t.telegramChatId, text: msgText, db });
        if (r.ok) sent += 1;
      }
    }

    return {
      ok: true,
      status: 'ok',
      summary: `Alertas da despensa (${alerts.length} item(ns)) enviados para ${sent} morador(es).`,
    };
  }

  // Custom routine execution
  const customRow = await db
    .prepare(`SELECT name FROM inara_routines WHERE routine_key = ? LIMIT 1`)
    .bind(routineKey)
    .first<{ name: string }>();

  if (customRow) {
    const targets = await loadLinkedResidentTargets(db, todayIso, nowHhmm);
    const msgText = `🔔 Lembrete da casa: ${customRow.name}`;
    let sent = 0;
    if (token) {
      for (const t of targets) {
        if (!shouldSendProactiveToStatus(routineKey, t.availabilityStatus)) continue;
        const r = await sendTelegramMessage({ token, chatId: t.telegramChatId, text: msgText, db });
        if (r.ok) sent += 1;
      }
    }
    await db
      .prepare(
        `UPDATE inara_routines SET last_run_date = ?, last_run_at = ?, updated_at = ? WHERE routine_key = ?`
      )
      .bind(todayIso, nowIso, nowIso, routineKey)
      .run();

    return {
      ok: true,
      status: 'ok',
      summary: `Rotina customizada "${customRow.name}" enviada para ${sent} morador(es).`,
    };
  }

  return { ok: false, status: 'unknown', summary: 'Rotina desconhecida.' };
}

export async function runDueInaraRoutines(
  env: WorkerEnv,
  now: Date = new Date()
): Promise<Array<{ routineKey: string; status: string; summary: string }>> {
  const db = env.DB;
  if (!db) return [];

  await ensureDefaultRoutines(db);
  const [settings, rows] = await Promise.all([
    getOrInitHouseSettings(db),
    db
      .prepare(`SELECT * FROM inara_routines WHERE is_active = 1`)
      .all<{
        routine_key: InaraRoutineKey;
        schedule_hhmm: string | null;
        days_of_week_json: string;
        last_run_date: string | null;
        last_run_at: string | null;
      }>(),
  ]);

  const todayIso = getLogicalDate(now);
  const nowHhmm = formatSaoPauloHhmm(now);
  const results: Array<{ routineKey: string; status: string; summary: string }> = [];

  for (const r of rows.results ?? []) {
    const due = isRoutineDueForSchedule({
      routineKey: r.routine_key,
      scheduleHhmm: r.schedule_hhmm,
      daysOfWeekJson: r.days_of_week_json,
      lastRunDate: r.last_run_date,
      lastRunAt: r.last_run_at,
      todayIso,
      nowHhmm,
      nowMs: now.getTime(),
      idleTimeMin: settings.idleTimeMin,
    });
    if (!due) continue;

    try {
      const outcome = await runSingleInaraRoutine(env, r.routine_key, { now });
      results.push({ routineKey: r.routine_key, status: outcome.status, summary: outcome.summary });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'erro';
      await writeInaraBotLog(db, {
        level: 'error',
        category: 'routine',
        message: `Rotina ${r.routine_key} falhou: ${msg}`,
      });
      results.push({ routineKey: r.routine_key, status: 'error', summary: msg });
    }
  }

  return results;
}
