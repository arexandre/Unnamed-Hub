import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { loadAvencaExportBundle } from '@/core/avenca/hubAdapter';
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
    avencaBundle,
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
    inaraTaskMeta,
    inaraShoppingMeta,
    inaraHouseSettings,
    inaraResidentStats,
    inaraShortcuts,
    inaraHouseExpenses,
    inaraDailyJournal,
    inaraRoutines,
    inaraChatHistory,
    inaraPantryItems,
    inaraRecipes,
    inaraRecipeIngredients,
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
    loadAvencaExportBundle(db, user.id),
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
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_task_meta ORDER BY seq_id ASC').all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_shopping_meta').all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT id, persona_mode, sarcasm_level, idle_time_min, house_address, house_rules, custom_persona_notes, updated_at FROM inara_house_settings WHERE id = ?').bind('default').first().catch(() => null)
      : Promise.resolve(null),
    user.inHousehold
      ? db.prepare('SELECT user_id, xp_total, telegram_username, personal_context, food_restrictions, updated_at FROM inara_resident_stats').all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT id, command, title, response_text, is_active, updated_at FROM inara_shortcuts ORDER BY command ASC').all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_house_expenses ORDER BY expense_date DESC').all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_daily_journal ORDER BY journal_date DESC LIMIT 30').all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_routines ORDER BY routine_key ASC').all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT id, channel, role, content, created_at FROM inara_chat_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').bind(user.id).all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_pantry_items WHERE deleted_at IS NULL ORDER BY name ASC').all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_recipes WHERE deleted_at IS NULL ORDER BY title ASC').all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    user.inHousehold
      ? db.prepare('SELECT * FROM inara_recipe_ingredients').all().catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    schemaVersion: 'sprint-9b',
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
    inaraTaskMeta: inaraTaskMeta.results ?? [],
    inaraShoppingItems: inaraShoppingItems.results ?? [],
    inaraShoppingMeta: inaraShoppingMeta.results ?? [],
    inaraNotes: inaraNotes.results ?? [],
    inaraHouseSettings: inaraHouseSettings ?? null,
    inaraResidentStats: inaraResidentStats.results ?? [],
    inaraShortcuts: inaraShortcuts.results ?? [],
    inaraHouseExpenses: inaraHouseExpenses.results ?? [],
    inaraDailyJournal: inaraDailyJournal.results ?? [],
    inaraRoutines: inaraRoutines.results ?? [],
    inaraChatHistory: inaraChatHistory.results ?? [],
    inaraPantryItems: inaraPantryItems.results ?? [],
    inaraRecipes: inaraRecipes.results ?? [],
    inaraRecipeIngredients: inaraRecipeIngredients.results ?? [],
    calendarEvents: calendarEvents.results ?? [],
    ...avencaBundle,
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
