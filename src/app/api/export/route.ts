import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { resolveUserSettings } from '@/core/settings/cascade';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { user, db } = auth;

  const [
    settings,
    timeWindows,
    habitEvents,
    dailySignals,
    memoryDocs,
    jobs,
    suggestions,
    goals,
    gymWorkouts,
    gymBodyMetrics,
    books,
    readingSessions,
    nutritionTargets,
    nutritionLogs,
    nutritionPresets,
    inaraTasks,
    inaraShoppingItems,
    inaraNotes,
    calendarEvents,
    userAppearance,
    userStreakRules,
    userModuleRules,
    avencaProducts,
    avencaRoutineSteps,
    avencaLogs,
    availabilitySchedules,
    timeOff,
    calendarCategories,
    calendarRecurringItems,
    calendarOccurrenceLogs,
    calendarExternalEvents,
    icsFeedMeta,
    financeAccounts,
    financeTransactions,
    financeRecurringBills,
    financeBudgets,
    aiUsageSummary,
  ] = await Promise.all([
    resolveUserSettings(db, user.id),
    db.prepare('SELECT * FROM time_windows WHERE user_id = ? ORDER BY sort_order ASC').bind(user.id).all(),
    db.prepare('SELECT * FROM habit_events WHERE user_id = ? ORDER BY created_at DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM daily_signals WHERE user_id = ? ORDER BY logical_date DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM ai_memory_docs WHERE user_id = ? ORDER BY sector_key ASC').bind(user.id).all(),
    db.prepare('SELECT * FROM ai_scheduled_jobs WHERE user_id = ? ORDER BY schedule_hhmm ASC').bind(user.id).all(),
    db.prepare('SELECT * FROM ai_suggestions WHERE user_id = ? ORDER BY created_at DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY updated_at DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM gym_workouts WHERE user_id = ? ORDER BY business_date DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM gym_body_metrics WHERE user_id = ? ORDER BY measured_date DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM books WHERE user_id = ? ORDER BY updated_at DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM reading_sessions WHERE user_id = ? ORDER BY business_date DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM nutrition_targets WHERE user_id = ?').bind(user.id).first(),
    db.prepare('SELECT * FROM nutrition_logs WHERE user_id = ? ORDER BY created_at DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM nutrition_presets WHERE user_id = ? ORDER BY use_count DESC').bind(user.id).all(),
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_tasks ORDER BY created_at DESC').all()
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_shopping_items ORDER BY created_at DESC').all()
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_notes ORDER BY created_at DESC').all()
      : Promise.resolve({ results: [] }),
    db.prepare('SELECT * FROM calendar_events WHERE user_id = ? ORDER BY event_date DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM user_appearance WHERE user_id = ?').bind(user.id).first(),
    db.prepare('SELECT * FROM user_streak_rules WHERE user_id = ?').bind(user.id).first(),
    db.prepare('SELECT * FROM user_module_rules WHERE user_id = ? ORDER BY module_key ASC').bind(user.id).all(),
    db.prepare('SELECT * FROM avenca_products WHERE user_id = ? ORDER BY name ASC').bind(user.id).all(),
    db.prepare('SELECT * FROM avenca_routine_steps WHERE user_id = ? ORDER BY shift ASC, step_order ASC').bind(user.id).all(),
    db.prepare('SELECT * FROM avenca_logs WHERE user_id = ? ORDER BY business_date DESC').bind(user.id).all(),
    db.prepare('SELECT * FROM user_availability_schedules WHERE user_id = ? ORDER BY block_type ASC, start_time ASC').bind(user.id).all().catch(() => ({ results: [] })),
    db.prepare('SELECT * FROM user_time_off WHERE user_id = ? ORDER BY start_date DESC').bind(user.id).all().catch(() => ({ results: [] })),
    db.prepare('SELECT * FROM calendar_categories WHERE user_id = ? ORDER BY name ASC').bind(user.id).all().catch(() => ({ results: [] })),
    db.prepare('SELECT * FROM calendar_recurring_items WHERE user_id = ? ORDER BY start_date DESC').bind(user.id).all().catch(() => ({ results: [] })),
    db.prepare('SELECT * FROM calendar_occurrence_logs WHERE user_id = ? ORDER BY occurrence_date DESC').bind(user.id).all().catch(() => ({ results: [] })),
    db.prepare('SELECT * FROM calendar_external_events WHERE user_id = ? ORDER BY event_date DESC').bind(user.id).all().catch(() => ({ results: [] })),
    db.prepare('SELECT export_enabled, last_synced_at, updated_at FROM calendar_ics_feeds WHERE user_id = ?').bind(user.id).first().catch(() => null),
    db.prepare('SELECT * FROM finance_accounts WHERE user_id = ? ORDER BY created_at ASC').bind(user.id).all().catch(() => ({ results: [] })),
    db.prepare('SELECT * FROM finance_transactions WHERE user_id = ? ORDER BY tx_date DESC, created_at DESC').bind(user.id).all().catch(() => ({ results: [] })),
    db.prepare('SELECT * FROM finance_recurring_bills WHERE user_id = ? ORDER BY due_day ASC').bind(user.id).all().catch(() => ({ results: [] })),
    db.prepare('SELECT * FROM finance_budgets WHERE user_id = ? ORDER BY category ASC').bind(user.id).all().catch(() => ({ results: [] })),
    db.prepare(
      `SELECT COUNT(*) AS totalCalls,
              COALESCE(SUM(prompt_tokens), 0) AS promptTokens,
              COALESCE(SUM(output_tokens), 0) AS outputTokens
         FROM ai_usage_logs
        WHERE user_id = ?`
    ).bind(user.id).first().catch(() => ({ totalCalls: 0, promptTokens: 0, outputTokens: 0 })),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    schemaVersion: 'sprint-7',
    user,
    userAppearance: userAppearance ?? null,
    userStreakRules: userStreakRules ?? null,
    userModuleRules: userModuleRules.results ?? [],
    settings,
    timeWindows: timeWindows.results ?? [],
    habitEvents: habitEvents.results ?? [],
    dailySignals: dailySignals.results ?? [],
    aiMemoryDocs: memoryDocs.results ?? [],
    aiScheduledJobs: jobs.results ?? [],
    aiSuggestions: suggestions.results ?? [],
    aiUsageSummary: aiUsageSummary ?? { totalCalls: 0, promptTokens: 0, outputTokens: 0 },
    goals: goals.results ?? [],
    gymWorkouts: gymWorkouts.results ?? [],
    gymBodyMetrics: gymBodyMetrics.results ?? [],
    books: books.results ?? [],
    readingSessions: readingSessions.results ?? [],
    nutritionTargets: nutritionTargets ?? null,
    nutritionLogs: nutritionLogs.results ?? [],
    nutritionPresets: nutritionPresets.results ?? [],
    inaraTasks: inaraTasks.results ?? [],
    inaraShoppingItems: inaraShoppingItems.results ?? [],
    inaraNotes: inaraNotes.results ?? [],
    calendarEvents: calendarEvents.results ?? [],
    avencaProducts: avencaProducts.results ?? [],
    avencaRoutineSteps: avencaRoutineSteps.results ?? [],
    avencaLogs: avencaLogs.results ?? [],
    userAvailabilitySchedules: availabilitySchedules.results ?? [],
    userTimeOff: timeOff.results ?? [],
    calendarCategories: calendarCategories.results ?? [],
    calendarRecurringItems: calendarRecurringItems.results ?? [],
    calendarOccurrenceLogs: calendarOccurrenceLogs.results ?? [],
    calendarExternalEvents: calendarExternalEvents.results ?? [],
    calendarIcsFeedMeta: icsFeedMeta ?? null,
    financeAccounts: financeAccounts.results ?? [],
    financeTransactions: financeTransactions.results ?? [],
    financeRecurringBills: financeRecurringBills.results ?? [],
    financeBudgets: financeBudgets.results ?? [],
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="hub-export-${user.username}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
