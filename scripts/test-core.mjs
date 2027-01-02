import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-core-test-'));

async function main() {
  try {
    execSync(
      `npx tsc src/core/types.ts src/core/time.ts src/core/streak.ts src/core/modules/registry.ts src/core/home/quickShortcuts.ts src/core/navigation/historyStack.ts src/core/finances/money.ts src/core/ai/config.ts src/core/auth/types.ts src/core/auth/policies.ts src/core/auth/permissions.ts src/core/auth/secrets.ts src/core/auth/session.ts src/core/auth/pinHash.ts src/core/auth/d1AuthRules.ts src/core/appearance/googleFonts.ts src/core/appearance/presets.ts src/core/appearance/bootScript.ts src/core/ui/loadingTiming.ts src/core/timeWindows.ts src/core/cron/schedule.ts src/core/settings/catalog.ts src/core/settings/cascade.ts src/core/sprint2/progress.ts src/core/sprint2/academia.ts src/core/sprint2/leitura.ts src/core/sprint2/companero.ts src/core/sprint3/inara.ts src/core/sprint3/calendar.ts src/core/sprint4/avenca.ts src/core/avenca/types.ts src/core/avenca/navigation.ts src/core/avenca/activesCompendium.ts src/core/avenca/interactionMatrix.ts src/core/avenca/clinicalEngine.ts src/core/avenca/clinicalTriage.ts src/core/avenca/assessmentsEngine.ts src/core/avenca/weather.ts src/core/avenca/statsEngine.ts src/core/avenca/labNotifications.ts src/core/avenca/productCatalog.ts src/core/avenca/purchaseAdvisor.ts src/core/avenca/contextualTips.ts src/core/rules/moduleRules.ts src/core/calendar/recurrence.ts src/core/calendar/availabilityEngine.ts src/core/calendar/ics.ts src/core/inara/roundRobin.ts src/core/inara/settlement.ts src/core/inara/holidays.ts src/core/inara/personaPrompt.ts src/core/inara/telegramClient.ts src/core/inara/telegramGuards.ts src/core/inara/pantryEngine.ts src/core/inara/recipesEngine.ts src/core/inara/houseScore.ts src/core/inara/autoTasksEngine.ts src/core/inara/quickShopping.ts src/core/catalogs/normalize.ts src/core/catalogs/nutritionCalc.ts src/core/catalogs/externalApis.ts src/core/catalogs/seedData.ts --outDir "${outDir}" --module commonjs --target ES2022 --moduleResolution node --esModuleInterop --strict --skipLibCheck`,
      { stdio: 'inherit' }
    );

    const { getLogicalDate, addLogicalDays } = require(path.join(outDir, 'time.js'));
    const {
      computeDayPoints,
      evaluateStreak,
      DEFAULT_MODULE_WEIGHTS,
      DEFAULT_DAILY_FLOOR,
      DEFAULT_DAILY_FULL_GOAL,
    } = require(path.join(outDir, 'streak.js'));
    const {
      resolveAiConfigFromEnv,
      assertAiCallable,
      toPublicAiStatus,
      GeminiClientError,
      DEFAULT_GEMINI_MODEL,
      DEFAULT_GEMINI_MODEL_LITE,
      FALLBACK_GEMINI_MODEL,
      formatFriendlyGeminiError,
      runGeminiWithModelFallback,
    } = require(path.join(outDir, 'ai', 'config.js'));
    const {
      validatePinRule,
      parseAuthUsersSecret,
      parseAuthUsersSecretDetailed,
      findAndVerifySecretUser,
      findAndVerifyUserByPin,
    } = require(path.join(outDir, 'auth', 'secrets.js'));
    const { signSessionToken, verifySessionToken } = require(path.join(outDir, 'auth', 'session.js'));
    const { isTimeInWindow, getActiveTimeWindow } = require(path.join(outDir, 'timeWindows.js'));
    const { computeNextRunAt } = require(path.join(outDir, 'cron', 'schedule.js'));
    const { fuzzySearchSettings } = require(path.join(outDir, 'settings', 'catalog.js'));
    const { mergeSettingsCascade } = require(path.join(outDir, 'settings', 'cascade.js'));

    const makeSettings = (overrides = {}) => ({
      dailyFloor: DEFAULT_DAILY_FLOOR,
      dailyFullGoal: DEFAULT_DAILY_FULL_GOAL,
      simulatedDayOffset: 0,
      enabledModules: {
        companero: true,
        academia: true,
        leitura: true,
        avenca: true,
        inara: true,
        layers: true,
        financas: true,
      },
      moduleWeights: { ...DEFAULT_MODULE_WEIGHTS },
      ...overrides,
    });

    const makeEvent = (logicalDate, moduleId, points, suffix = '1') => ({
      id: `ev_${logicalDate}_${moduleId}_${suffix}`,
      userId: 'usr_test',
      moduleId,
      logicalDate,
      points,
      label: moduleId,
      createdAt: `${logicalDate}T15:00:00.000Z`,
    });

    // 1) America/Sao_Paulo 04:00 logical cutoff
    assert.equal(getLogicalDate(new Date('2026-05-10T06:59:00.000Z')), '2026-05-09');
    assert.equal(getLogicalDate(new Date('2026-05-10T07:00:00.000Z')), '2026-05-10');
    assert.equal(getLogicalDate(new Date('2026-05-10T15:00:00.000Z'), 2), '2026-05-12');

    // 2) Anti-fraud daily cap
    const spamCompanero = [
      makeEvent('2026-05-10', 'companero', 1, '1'),
      makeEvent('2026-05-10', 'companero', 1, '2'),
      makeEvent('2026-05-10', 'companero', 1, '3'),
      makeEvent('2026-05-10', 'companero', 1, '4'),
    ];
    assert.equal(computeDayPoints(spamCompanero, DEFAULT_MODULE_WEIGHTS).total, 1);

    // 3) Shield earned every 5 consecutive days & consumed automatically
    const settings = makeSettings();
    const start = '2026-05-01';
    const events = [];
    const closed = [];
    for (let i = 0; i < 5; i += 1) {
      const day = addLogicalDays(start, i);
      events.push(makeEvent(day, 'academia', 3));
      events.push(makeEvent(day, 'leitura', 2));
      closed.push(day);
    }
    const after5 = evaluateStreak({
      events,
      settings,
      logicalToday: '2026-05-06',
      closedDates: closed,
      seedStartDate: start,
    });
    assert.equal(after5.currentStreak, 5);
    assert.equal(after5.shields, 1);

    const afterShield = evaluateStreak({
      events: [...events, makeEvent('2026-05-06', 'companero', 1)],
      settings,
      logicalToday: '2026-05-06',
      closedDates: [...closed, '2026-05-06'],
      seedStartDate: start,
    });
    assert.equal(afterShield.currentStreak, 5);
    assert.equal(afterShield.shields, 0);
    assert.equal(afterShield.todayStatus, 'shielded');

    const afterReset = evaluateStreak({
      events: [...events, makeEvent('2026-05-06', 'companero', 1)],
      settings,
      logicalToday: '2026-05-07',
      closedDates: [...closed, '2026-05-06', '2026-05-07'],
      seedStartDate: start,
    });
    assert.equal(afterReset.currentStreak, 0);
    assert.equal(afterReset.todayStatus, 'missed');

    // 4) Max 2 shields cap
    const events15 = [];
    const closed15 = [];
    for (let i = 0; i < 15; i += 1) {
      const day = addLogicalDays(start, i);
      events15.push(makeEvent(day, 'academia', 3));
      events15.push(makeEvent(day, 'companero', 1));
      closed15.push(day);
    }
    assert.equal(
      evaluateStreak({
        events: events15,
        settings,
        logicalToday: '2026-05-16',
        closedDates: closed15,
        seedStartDate: start,
      }).shields,
      2
    );

    // 5) Dormant Gemini client configuration & safety lock
    const emptyCfg = resolveAiConfigFromEnv({});
    assert.equal(emptyCfg.defaultModel, DEFAULT_GEMINI_MODEL);
    assert.equal(emptyCfg.liteModel, DEFAULT_GEMINI_MODEL_LITE);
    assert.throws(() => assertAiCallable(emptyCfg), { code: 'AI_DISABLED' });
    const disabledWithKey = resolveAiConfigFromEnv({
      GEMINI_API_KEY: 'dummy-test-key-value',
      AI_FEATURES_ENABLED: 'false',
    });
    assert.throws(() => assertAiCallable(disabledWithKey), { code: 'AI_DISABLED' });
    assert.equal(JSON.stringify(toPublicAiStatus(disabledWithKey)).includes('dummy-test-key-value'), false);

    // 6) PIN rules & AUTH_USERS_SECRET parsing
    assert.equal(validatePinRule('123456', 'admin').valid, false);
    assert.equal(validatePinRule('12345678', 'admin').valid, true);
    assert.equal(validatePinRule('12345', 'full_user').valid, false);
    assert.equal(validatePinRule('123456', 'restricted_resident').valid, true);

    const parsedUsers = parseAuthUsersSecret(
      JSON.stringify([
        { id: 'u1', username: 'Admin', displayName: 'Admin', pin: '12345678', role: 'admin', inHousehold: true },
        { id: 'u2', username: 'weak', displayName: 'Weak', pin: '1234', role: 'admin', inHousehold: false },
        { id: 'u3', username: 'casa', displayName: 'Morador', pin: '654321', role: 'restricted_resident', inHousehold: true },
      ])
    );
    assert.equal(parsedUsers.length, 2);
    assert.equal(findAndVerifySecretUser(parsedUsers, 'admin', '12345678')?.id, 'u1');
    assert.equal(findAndVerifySecretUser(parsedUsers, 'admin', '00000000'), null);

    // Tolerant parsing (outer quotes, double-encoded JSON, pre-parsed array) without relaxing PIN rules
    const rawJson = JSON.stringify([
      { id: 'u1', username: 'admin', displayName: 'Admin', pin: '12345678', role: 'admin', inHousehold: true },
    ]);
    assert.equal(parseAuthUsersSecretDetailed(`  '${rawJson}'  `).ok, true);
    assert.equal(parseAuthUsersSecretDetailed(JSON.stringify(rawJson)).ok, true);
    assert.equal(parseAuthUsersSecretDetailed(JSON.parse(rawJson)).ok, true);
    assert.deepEqual(parseAuthUsersSecretDetailed('   '), { ok: false, code: 'MISSING_AUTH_USERS_SECRET' });
    assert.deepEqual(parseAuthUsersSecretDetailed('{bad json'), { ok: false, code: 'INVALID_AUTH_USERS_JSON' });
    assert.deepEqual(
      parseAuthUsersSecretDetailed(JSON.stringify([{ id: 'u1', username: 'admin', pin: '123456', role: 'admin' }])),
      { ok: false, code: 'INVALID_PIN_RULES' }
    );
    // Same PIN across different usernames is now allowed (username + PIN auth)
    const sharedPinParsed = parseAuthUsersSecretDetailed(
      JSON.stringify([
        { id: 'u1', username: 'admin', displayName: 'Admin', pin: '12345678', role: 'admin' },
        { id: 'u2', username: 'morador', displayName: 'Morador', pin: '12345678', role: 'restricted_resident' },
      ])
    );
    assert.equal(sharedPinParsed.ok, true);
    if (sharedPinParsed.ok) {
      assert.equal(sharedPinParsed.users.length, 2);
      assert.equal(findAndVerifySecretUser(sharedPinParsed.users, 'Admin', '12345678')?.id, 'u1');
      assert.equal(findAndVerifySecretUser(sharedPinParsed.users, 'morador', '12345678')?.id, 'u2');
      assert.equal(findAndVerifySecretUser(sharedPinParsed.users, 'morador', '00000000'), null);
      assert.equal(findAndVerifySecretUser(sharedPinParsed.users, 'unknown', '12345678'), null);
    }
    assert.equal(findAndVerifyUserByPin(parsedUsers, '12345678')?.id, 'u1');
    assert.equal(findAndVerifyUserByPin(parsedUsers, '654321')?.id, 'u3');
    assert.equal(findAndVerifyUserByPin(parsedUsers, '999999'), null);
    assert.equal(findAndVerifyUserByPin(parsedUsers, 'abcdef'), null);

    // 7) Web Crypto HMAC-SHA256 session token sign/verify
    const secret = 'test-session-secret-with-at-least-32-chars!!';
    const token = await signSessionToken(
      { sub: 'u1', username: 'admin', role: 'admin' },
      secret,
      1000
    );
    const claims = await verifySessionToken(token, secret, 2000);
    assert.equal(claims?.sub, 'u1');
    assert.equal(await verifySessionToken(token, 'wrong-secret-value-at-least-32-chars!!', 2000), null);
    assert.equal(await verifySessionToken(token, secret, 1000 + 61 * 24 * 60 * 60), null);

    // 8) Overnight Time Windows
    assert.equal(isTimeInWindow('22:30', '18:00', '04:00'), true);
    assert.equal(isTimeInWindow('02:15', '18:00', '04:00'), true);
    assert.equal(isTimeInWindow('04:00', '18:00', '04:00'), false);
    assert.equal(isTimeInWindow('10:00', '18:00', '04:00'), false);
    const activeWin = getActiveTimeWindow(
      [
        { id: '1', userId: 'u', name: 'Manhã', startHhmm: '05:00', endHhmm: '12:00', moduleIds: [], sortOrder: 0, isActive: true },
        { id: '2', userId: 'u', name: 'Noite', startHhmm: '18:00', endHhmm: '04:00', moduleIds: [], sortOrder: 1, isActive: true },
      ],
      '01:30'
    );
    assert.equal(activeWin?.name, 'Noite');

    // 9) Heartbeat Cron computeNextRunAt in America/Sao_Paulo (UTC-3)
    // 2026-05-10 20:00 UTC == 17:00 SP -> next 22:30 SP == 2026-05-11 01:30 UTC
    const nextRun = computeNextRunAt('22:30', [0, 1, 2, 3, 4, 5, 6], new Date('2026-05-10T20:00:00.000Z'));
    assert.equal(nextRun, '2026-05-11T01:30:00.000Z');

    // 10) 3-layer settings cascade respecting locked_by_admin
    const resolved = mergeSettingsCascade([
      {
        id: 's1',
        layer: 'admin_global',
        user_id: null,
        setting_key: 'gamification.ai_missions_enabled',
        value_json: 'false',
        locked_by_admin: 1,
        updated_at: '2026-05-10T00:00:00Z',
      },
      {
        id: 's2',
        layer: 'user_pref',
        user_id: 'u1',
        setting_key: 'gamification.ai_missions_enabled',
        value_json: 'true',
        locked_by_admin: 0,
        updated_at: '2026-05-10T00:00:00Z',
      },
      {
        id: 's3',
        layer: 'user_pref',
        user_id: 'u1',
        setting_key: 'streak.daily_floor',
        value_json: '5',
        locked_by_admin: 0,
        updated_at: '2026-05-10T00:00:00Z',
      },
    ]);
    assert.equal(resolved.values['gamification.ai_missions_enabled'], false);
    assert.equal(resolved.meta['gamification.ai_missions_enabled'].lockedByAdmin, true);
    assert.equal(resolved.values['streak.daily_floor'], 5);

    // 11) Fuzzy settings search
    const notifResults = fuzzySearchSettings('notificasao', false);
    assert.ok(notifResults.some((r) => r.folder === 'notificacoes'));
    const alertaResults = fuzzySearchSettings('alerta', false);
    assert.ok(alertaResults.some((r) => r.folder === 'notificacoes'));
    const pinUser = fuzzySearchSettings('pin', false);
    assert.equal(pinUser.some((r) => r.folder === 'admin'), false);
    const pinAdmin = fuzzySearchSettings('pin', true);
    assert.ok(pinAdmin.some((r) => r.folder === 'admin'));

    // 12) Sprint 2 — Leitura: delta pages/end_page, revert, and period totals
    const {
      computeReadingSessionDelta,
      computeReadingPageRevert,
      computeReadingPeriodTotals,
    } = require(path.join(outDir, 'sprint2', 'leitura.js'));
    const rdPages = computeReadingSessionDelta({
      currentPage: 40,
      totalPages: 200,
      mode: 'pages_read',
      value: 25,
    });
    assert.deepEqual(rdPages, { ok: true, pagesRead: 25, newCurrentPage: 65, reachedEnd: false });
    const rdEnd = computeReadingSessionDelta({
      currentPage: 180,
      totalPages: 200,
      mode: 'end_page',
      value: 215,
    });
    assert.deepEqual(rdEnd, { ok: true, pagesRead: 20, newCurrentPage: 200, reachedEnd: true });
    assert.equal(
      computeReadingSessionDelta({ currentPage: 50, totalPages: 200, mode: 'end_page', value: 40 }).ok,
      false
    );
    assert.equal(computeReadingPageRevert(65, 25), 40);
    assert.equal(computeReadingPageRevert(10, 25), 0);
    const rdTotals = computeReadingPeriodTotals(
      [
        { businessDate: '2026-05-10', pagesRead: 20, minutes: 30, deletedAt: null },
        { businessDate: '2026-05-05', pagesRead: 15, minutes: 20, deletedAt: null },
        { businessDate: '2026-05-01', pagesRead: 40, minutes: 60, deletedAt: null },
        { businessDate: '2026-05-10', pagesRead: 99, minutes: 99, deletedAt: '2026-05-10T12:00:00Z' },
      ],
      '2026-05-10'
    );
    assert.equal(rdTotals.weekPages, 35);
    assert.equal(rdTotals.monthPages, 75);
    assert.equal(rdTotals.weekSessions, 2);
    assert.equal(rdTotals.monthMinutes, 110);

    // 13) Sprint 2 — Compañero: layered calories (base + bonus), protein, hydration
    const {
      computeNutritionSummary,
      DEFAULT_NUTRITION_TARGETS,
    } = require(path.join(outDir, 'sprint2', 'companero.js'));
    const nutBase = computeNutritionSummary({
      logs: [
        { logType: 'meal', kcal: 800, proteinG: 50, waterMl: 0 },
        { logType: 'meal', kcal: 700, proteinG: 45, waterMl: 0 },
        { logType: 'water', kcal: 0, proteinG: 0, waterMl: 1000 },
        { logType: 'meal', kcal: 999, proteinG: 99, waterMl: 0, deletedAt: '2026-05-10T12:00:00Z' },
      ],
      targets: DEFAULT_NUTRITION_TARGETS,
    });
    assert.equal(nutBase.kcalZone, 'base');
    assert.equal(nutBase.baseUsedKcal, 1500);
    assert.equal(nutBase.baseRemainingKcal, 500);
    assert.equal(nutBase.bonusUsedKcal, 0);
    assert.equal(nutBase.totalProteinG, 95);
    assert.equal(nutBase.totalWaterMl, 1000);
    const nutBonus = computeNutritionSummary({
      logs: [{ logType: 'meal', kcal: 2150, proteinG: 140, waterMl: 0 }],
      targets: DEFAULT_NUTRITION_TARGETS,
    });
    assert.equal(nutBonus.kcalZone, 'bonus');
    assert.equal(nutBonus.baseUsedKcal, 2000);
    assert.equal(nutBonus.bonusUsedKcal, 150);
    assert.equal(nutBonus.bonusRemainingKcal, 150);
    const nutOver = computeNutritionSummary({
      logs: [{ logType: 'meal', kcal: 2500, proteinG: 150, waterMl: 0 }],
      targets: DEFAULT_NUTRITION_TARGETS,
    });
    assert.equal(nutOver.kcalZone, 'above_reserve');
    assert.equal(nutOver.overCeilingKcal, 200);

    // 14) Sprint 2 — Academia: bioimpedance deltas, sparkline, weekly session count
    const {
      computeBioimpedanceComparison,
      buildSparklinePoints,
      countWeeklySessions,
    } = require(path.join(outDir, 'sprint2', 'academia.js'));
    const bio = computeBioimpedanceComparison([
      { id: 'm1', measuredDate: '2026-05-01', weightKg: 80.2, bodyFatPct: 18.0, muscleMassKg: 35.0, waterPct: 58.0, notes: '', createdAt: '2026-05-01T08:00:00Z' },
      { id: 'm2', measuredDate: '2026-05-10', weightKg: 78.9, bodyFatPct: 17.2, muscleMassKg: 35.4, waterPct: 58.6, notes: '', createdAt: '2026-05-10T08:00:00Z' },
    ]);
    assert.equal(bio.latest?.id, 'm2');
    assert.equal(bio.weightDeltaKg, -1.3);
    assert.equal(bio.bodyFatDeltaPct, -0.8);
    assert.equal(bio.muscleMassDeltaKg, 0.4);
    assert.equal(bio.waterDeltaPct, 0.6);
    const spark = buildSparklinePoints([80, 79, 78], 100, 50, 10);
    assert.equal(spark.coords.length, 3);
    assert.equal(spark.min, 78);
    assert.equal(spark.max, 80);
    assert.equal(
      countWeeklySessions(
        [
          { businessDate: '2026-05-10', deletedAt: null },
          { businessDate: '2026-05-10', deletedAt: null },
          { businessDate: '2026-05-04', deletedAt: null },
          { businessDate: '2026-05-03', deletedAt: null },
          { businessDate: '2026-05-09', deletedAt: '2026-05-09T18:00:00Z' },
        ],
        '2026-05-10'
      ),
      3
    );

    // 15) Sprint 2 — Progress aggregation (7d & 30d)
    const { evaluateProgressFromEvents } = require(path.join(outDir, 'sprint2', 'progress.js'));
    const progEvents = [];
    for (let i = 0; i < 6; i += 1) {
      const day = addLogicalDays('2026-05-05', i);
      progEvents.push(makeEvent(day, 'academia', 3));
      progEvents.push(makeEvent(day, 'leitura', 2));
      progEvents.push(makeEvent(day, 'avenca', 2));
    }
    const prog = evaluateProgressFromEvents({
      events: progEvents,
      dailyFloor: 4,
      dailyFullGoal: 7,
      logicalToday: '2026-05-10',
    });
    assert.equal(prog.days7.length, 7);
    assert.equal(prog.days30.length, 30);
    assert.equal(prog.snapshot.currentStreak, 6);
    assert.equal(prog.snapshot.shields, 1);
    assert.equal(prog.weeklySummary.completedDays, 6);
    assert.equal(prog.moduleTotals7d.academia.activeDays, 6);
    assert.equal(prog.moduleTotals7d.leitura.points, 12);

    // 16) Sprint 3 — Inara recurrence & filters
    const {
      computeNextRecurrenceDate,
      filterInaraTasks,
    } = require(path.join(outDir, 'sprint3', 'inara.js'));
    assert.equal(computeNextRecurrenceDate('2027-01-10', 'none'), null);
    assert.equal(computeNextRecurrenceDate('2027-01-10', 'daily'), '2027-01-11');
    assert.equal(computeNextRecurrenceDate('2027-01-10', 'weekly'), '2027-01-17');
    assert.equal(computeNextRecurrenceDate('2027-01-31', 'monthly'), '2027-02-28');
    assert.equal(computeNextRecurrenceDate('2028-01-31', 'monthly'), '2028-02-29'); // leap year
    assert.equal(computeNextRecurrenceDate('2027-12-15', 'monthly'), '2028-01-15');
    const inaraSample = [
      { id: '1', status: 'todo', dueDate: '2027-01-09', assignedToUserId: 'u1' },
      { id: '2', status: 'todo', dueDate: '2027-01-10', assignedToUserId: 'u2' },
      { id: '3', status: 'doing', dueDate: '2027-01-10', assignedToUserId: null },
      { id: '4', status: 'done', dueDate: '2027-01-10', assignedToUserId: 'u1' },
    ];
    assert.deepEqual(
      filterInaraTasks(inaraSample, 'overdue', 'u1', '2027-01-10').map((t) => t.id),
      ['1']
    );
    assert.deepEqual(
      filterInaraTasks(inaraSample, 'mine', 'u1', '2027-01-10').map((t) => t.id),
      ['1', '3']
    );
    assert.deepEqual(
      filterInaraTasks(inaraSample, 'today', 'u1', '2027-01-10').map((t) => t.id),
      ['2', '3']
    );
    assert.deepEqual(
      filterInaraTasks(inaraSample, 'done', 'u1', '2027-01-10').map((t) => t.id),
      ['4']
    );

    // 17) Sprint 3 — General Calendar aggregation & filters
    const {
      aggregateCalendarItems,
      filterCalendarItems,
      buildCalendarMonthCells,
    } = require(path.join(outDir, 'sprint3', 'calendar.js'));
    const cells = buildCalendarMonthCells('2027-01');
    assert.equal(cells.length % 7, 0);
    assert.equal(cells.filter((c) => c.inCurrentMonth).length, 31);
    const calItems = aggregateCalendarItems({
      monthYm: '2027-01',
      calendarEvents: [
        { id: 'c1', title: 'Dentista', eventDate: '2027-01-12', startTime: '09:30', category: 'saude', notes: '', isHousehold: false },
        { id: 'c2', title: 'Visita', eventDate: '2027-02-01', startTime: null, category: 'casa', notes: '', isHousehold: true },
      ],
      inaraTasks: [
        { id: 't1', title: 'Lixo', area: 'cozinha', status: 'todo', dueDate: '2027-01-12' },
      ],
      workouts: [
        { id: 'w1', businessDate: '2027-01-10', splitLabel: 'Inferiores', sessionSlot: 'manha', durationMin: 50 },
      ],
      readingSessions: [
        { id: 'r1', businessDate: '2027-01-10', bookTitle: 'Livro A', pagesRead: 20, minutes: 30 },
      ],
      goals: [
        { id: 'g1', title: 'Ler 2 livros', moduleKey: 'leitura', deadlineDate: '2027-01-31', status: 'active', currentValue: 1, targetValue: 2, unit: 'livros' },
      ],
    });
    assert.equal(calItems.length, 5); // c2 is in Feb so excluded
    assert.equal(filterCalendarItems(calItems, 'casa').length, 1);
    assert.equal(filterCalendarItems(calItems, 'academia').length, 1);
    assert.equal(filterCalendarItems(calItems, 'leitura').length, 1);
    assert.equal(filterCalendarItems(calItems, 'metas').length, 1);

    // 18) Sprint 3 — Resident isolation & Inara permission checks
    const {
      isResidentAllowedPath,
      canAccessInaraResidentApi,
      canAccessInaraFullApi,
    } = require(path.join(outDir, 'auth', 'permissions.js'));
    assert.equal(isResidentAllowedPath('/inara/morador'), true);
    assert.equal(isResidentAllowedPath('/api/inara/morador'), true);
    assert.equal(isResidentAllowedPath('/api/inara/morador/tasks/123'), true);
    assert.equal(isResidentAllowedPath('/api/auth/me'), true);
    assert.equal(isResidentAllowedPath('/api/events/abc'), true);
    assert.equal(isResidentAllowedPath('/inara'), false);
    assert.equal(isResidentAllowedPath('/api/inara'), false);
    assert.equal(isResidentAllowedPath('/api/inara/tasks'), false);
    assert.equal(isResidentAllowedPath('/calendario'), false);
    assert.equal(isResidentAllowedPath('/api/calendar'), false);
    assert.equal(isResidentAllowedPath('/api/academia'), false);
    assert.equal(canAccessInaraResidentApi({ role: 'restricted_resident', inHousehold: true }), true);
    assert.equal(canAccessInaraResidentApi({ role: 'restricted_resident', inHousehold: false }), false);
    assert.equal(canAccessInaraResidentApi({ role: 'admin', inHousehold: false }), false);
    assert.equal(canAccessInaraFullApi({ role: 'restricted_resident', inHousehold: true }), false);
    assert.equal(canAccessInaraFullApi({ role: 'full_user', inHousehold: true }), true);
    assert.equal(canAccessInaraFullApi({ role: 'full_user', inHousehold: false }), false);
    assert.equal(canAccessInaraFullApi({ role: 'admin', inHousehold: false }), false);

    // 19) Sprint 4 — PBKDF2 hashPin / verifyPin & PIN validation
    const { hashPin, verifyPin, validatePinForRole } = require(path.join(outDir, 'auth', 'pinHash.js'));
    assert.equal(validatePinForRole('1234567', 'admin').valid, false);
    assert.equal(validatePinForRole('12345678', 'admin').valid, true);
    assert.equal(validatePinForRole('12345', 'user').valid, false);
    assert.equal(validatePinForRole('123456', 'user').valid, true);
    assert.equal(validatePinForRole('123456', 'restricted_resident').valid, true);
    assert.equal(validatePinForRole('12ab56', 'user').valid, false);
    const hashedAdmin = await hashPin('87654321');
    assert.ok(hashedAdmin.startsWith('pbkdf2_sha256$100000$'));
    assert.equal(await verifyPin('87654321', hashedAdmin), true);
    assert.equal(await verifyPin('87654320', hashedAdmin), false);
    assert.equal(await verifyPin('87654321', 'invalid-hash'), false);
    const hashedAdmin2 = await hashPin('87654321');
    assert.notEqual(hashedAdmin, hashedAdmin2); // random salt

    // 20) Sprint 4 — Hybrid D1 -> env optional login rules & last-admin guard
    const {
      toUsersTableRole,
      toAuthUsersRole,
      normalizeUsername,
      resolveHybridLoginMode,
      canMutateD1AdminStatus,
    } = require(path.join(outDir, 'auth', 'd1AuthRules.js'));
    assert.equal(toUsersTableRole('user'), 'full_user');
    assert.equal(toAuthUsersRole('full_user'), 'user');
    assert.equal(normalizeUsername('  Alex.Hub  ').username, 'alex.hub');
    assert.equal(normalizeUsername('alex hub').ok, false);

    // No D1 users and no env secret -> 503
    assert.deepEqual(
      resolveHybridLoginMode({
        activeD1UserCount: 0,
        hasD1RecordForUsername: false,
        d1RecordActive: false,
        envSecretPresent: false,
        envSecretParseOk: false,
      }),
      { action: 'error_503', code: 'MISSING_AUTH_USERS_SECRET' }
    );
    // Active D1 user exists, NO env secret -> works normally!
    assert.deepEqual(
      resolveHybridLoginMode({
        activeD1UserCount: 1,
        hasD1RecordForUsername: true,
        d1RecordActive: true,
        envSecretPresent: false,
        envSecretParseOk: false,
      }),
      { action: 'verify_d1' }
    );
    // D1 inactive account overrides env (never falls back)
    assert.deepEqual(
      resolveHybridLoginMode({
        activeD1UserCount: 1,
        hasD1RecordForUsername: true,
        d1RecordActive: false,
        envSecretPresent: true,
        envSecretParseOk: true,
      }),
      { action: 'deny_inactive_d1' }
    );
    // Username absent in D1 falls back to env when present
    assert.deepEqual(
      resolveHybridLoginMode({
        activeD1UserCount: 1,
        hasD1RecordForUsername: false,
        d1RecordActive: false,
        envSecretPresent: true,
        envSecretParseOk: true,
      }),
      { action: 'verify_env' }
    );

    // Last active D1 admin protection
    assert.equal(
      canMutateD1AdminStatus({
        targetCurrentRole: 'admin',
        targetCurrentlyActive: true,
        activeD1AdminCount: 1,
        operation: 'delete',
      }).allowed,
      false
    );
    assert.equal(
      canMutateD1AdminStatus({
        targetCurrentRole: 'admin',
        targetCurrentlyActive: true,
        activeD1AdminCount: 1,
        operation: 'update',
        nextIsActive: false,
      }).allowed,
      false
    );
    assert.equal(
      canMutateD1AdminStatus({
        targetCurrentRole: 'admin',
        targetCurrentlyActive: true,
        activeD1AdminCount: 1,
        operation: 'update',
        nextRole: 'user',
      }).allowed,
      false
    );
    assert.equal(
      canMutateD1AdminStatus({
        targetCurrentRole: 'admin',
        targetCurrentlyActive: true,
        activeD1AdminCount: 2,
        operation: 'delete',
      }).allowed,
      true
    );

    // 21) Sprint 4 — Online Google Fonts sanitizer/URL + dynamic greeting
    const {
      sanitizeGoogleFontName,
      buildGoogleFontsCssUrl,
      formatDynamicGreeting,
    } = require(path.join(outDir, 'appearance', 'googleFonts.js'));
    assert.equal(sanitizeGoogleFontName('Bagel Fat One<script>'), 'Bagel Fat Onescript');
    assert.equal(sanitizeGoogleFontName('sistema'), 'Sistema');
    assert.equal(buildGoogleFontsCssUrl('Sistema', 'Sistema'), null);
    const fontUrl = buildGoogleFontsCssUrl('Bagel Fat One', 'Plus Jakarta Sans');
    assert.equal(
      fontUrl,
      'https://fonts.googleapis.com/css2?family=Bagel+Fat+One&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap'
    );
    assert.equal(
      formatDynamicGreeting({ displayName: 'Alexandre Silva', greetingName: '', greetingEnabled: true, hourOverride: 8 }),
      'Bom dia, Alexandre'
    );
    assert.equal(
      formatDynamicGreeting({ displayName: 'Alexandre Silva', greetingName: 'Alex', greetingEnabled: true, hourOverride: 15 }),
      'Boa tarde, Alex'
    );
    assert.equal(
      formatDynamicGreeting({ displayName: 'Alexandre Silva', greetingName: 'Alex', greetingEnabled: true, hourOverride: 22 }),
      'Boa noite, Alex'
    );
    assert.equal(
      formatDynamicGreeting({ displayName: 'Alexandre Silva', greetingName: 'Alex', greetingEnabled: true, hourOverride: 2 }),
      'Boa noite, Alex'
    );
    assert.equal(
      formatDynamicGreeting({ displayName: 'Alexandre Silva', greetingName: 'Alex', greetingEnabled: false, hourOverride: 8 }),
      null
    );

    // 22) Sprint 4 — Avenca shift, weekday cycle, expiry, adherence & Calendar integration
    const {
      detectAvencaShift,
      filterAvencaStepsForShiftAndDay,
      getProductExpiryStatus,
      buildAvencaAdherenceGrid,
    } = require(path.join(outDir, 'sprint4', 'avenca.js'));
    assert.equal(detectAvencaShift(new Date(), 9), 'manha');
    assert.equal(detectAvencaShift(new Date(), 16), 'manha');
    assert.equal(detectAvencaShift(new Date(), 17), 'noite');
    assert.equal(detectAvencaShift(new Date(), 23), 'noite');

    const avSteps = [
      { id: 's1', shift: 'noite', isActive: true, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], stepOrder: 1 },
      { id: 's2', shift: 'noite', isActive: true, daysOfWeek: [1, 3, 5], stepOrder: 0 }, // retinol Mon/Wed/Fri
      { id: 's3', shift: 'manha', isActive: true, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], stepOrder: 0 },
      { id: 's4', shift: 'noite', isActive: false, daysOfWeek: [1], stepOrder: 2 },
    ];
    assert.deepEqual(
      filterAvencaStepsForShiftAndDay(avSteps, 'noite', 1).map((s) => s.id),
      ['s2', 's1']
    );
    assert.deepEqual(
      filterAvencaStepsForShiftAndDay(avSteps, 'noite', 2).map((s) => s.id),
      ['s1']
    );
    assert.equal(getProductExpiryStatus('2027-01-01', '2027-01-10').status, 'expired');
    assert.equal(getProductExpiryStatus('2027-01-25', '2027-01-10').status, 'expiring_soon');
    assert.equal(getProductExpiryStatus('2027-06-01', '2027-01-10').status, 'ok');
    assert.equal(getProductExpiryStatus(null, '2027-01-10').status, 'none');

    const grid14 = buildAvencaAdherenceGrid(
      [
        { businessDate: '2027-01-10', shift: 'manha' },
        { businessDate: '2027-01-10', shift: 'noite' },
        { businessDate: '2027-01-09', shift: 'noite' },
      ],
      '2027-01-10',
      14
    );
    assert.equal(grid14.length, 14);
    assert.equal(grid14[13].manhaDone, true);
    assert.equal(grid14[13].noiteDone, true);
    assert.equal(grid14[12].manhaDone, false);
    assert.equal(grid14[12].noiteDone, true);

    const calWithAvenca = aggregateCalendarItems({
      monthYm: '2027-01',
      calendarEvents: [],
      inaraTasks: [],
      workouts: [],
      readingSessions: [],
      avencaLogs: [
        { id: 'al1', businessDate: '2027-01-10', shift: 'manha', completedCount: 3 },
        { id: 'al2', businessDate: '2027-02-01', shift: 'noite', completedCount: 2 },
      ],
      goals: [],
    });
    assert.equal(calWithAvenca.length, 1);
    assert.equal(filterCalendarItems(calWithAvenca, 'avenca').length, 1);
    assert.equal(filterCalendarItems(calWithAvenca, 'academia').length, 0);

    // 23) Sprint 4 — Resident isolation updated checks
    assert.equal(isResidentAllowedPath('/api/appearance'), true);
    assert.equal(isResidentAllowedPath('/api/auth/change-pin'), true);
    assert.equal(isResidentAllowedPath('/avenca'), false);
    assert.equal(isResidentAllowedPath('/api/avenca'), false);
    assert.equal(isResidentAllowedPath('/api/avenca/products'), false);
    assert.equal(isResidentAllowedPath('/ajustes/aparencia'), false);
    assert.equal(isResidentAllowedPath('/ajustes/admin'), false);
    assert.equal(isResidentAllowedPath('/api/admin/users'), false);

    // 24) Sprint 5 — 3-layer streak evaluation & bonus shield / reward progress
    const {
      DEFAULT_STREAK_RULES,
      DEFAULT_ALL_MODULE_RULES,
      evaluateDayStatus,
      evaluateBonusProgress,
      resolveCompaneroDayTargets,
      resolveNowBanner,
      normalizeAcademiaRule,
    } = require(path.join(outDir, 'rules', 'moduleRules.js'));

    const baseObs = {
      creatineDone: false,
      workouts: [],
      avencaManhaDone: false,
      avencaNoiteDone: false,
      totalWaterMl: 0,
      totalProteinG: 0,
      readingPagesToday: 0,
      readingSessionsToday: 0,
      readingSessionsThisWeek: 0,
      readingPagesThisWeek: 0,
      inaraDuePendingCount: 0,
      inaraCompletedTodayCount: 0,
    };

    const mondayRules = {
      ...DEFAULT_ALL_MODULE_RULES,
      academia: normalizeAcademiaRule({
        creatineObligation: 'mandatory',
        creatineTime: '08:00',
        creatinePoints: 1,
        weeklySchedule: [
          { dayOfWeek: 0, sessions: [] },
          {
            dayOfWeek: 1,
            sessions: [
              { id: 'm1', label: 'Treino Manhã - Pernas', split: 'Inferiores', time: '06:30', slot: 'manha', obligation: 'mandatory', points: 2 },
              { id: 'm2', label: 'Treino Noite - Superiores', split: 'Superiores', time: '18:30', slot: 'noite', obligation: 'mandatory', points: 2 },
            ],
          },
          { dayOfWeek: 2, sessions: [] },
          { dayOfWeek: 3, sessions: [{ id: 'w1', label: 'Treino Quarta', split: 'Full Body', time: '07:00', slot: 'manha', obligation: 'mandatory', points: 2 }] },
          { dayOfWeek: 4, sessions: [] },
          { dayOfWeek: 5, sessions: [] },
          { dayOfWeek: 6, sessions: [] },
        ],
      }),
    };

    // Monday 2027-01-04 (dayOfWeek = 1): points >= floor, but missing mandatory -> below_floor
    const monPartial = evaluateDayStatus({
      businessDate: '2027-01-04',
      streakRules: { ...DEFAULT_STREAK_RULES, floorPoints: 3, idealPoints: 7, requireMandatoryForFloor: true },
      moduleRules: mondayRules,
      observations: {
        ...baseObs,
        creatineDone: true,
        workouts: [{ splitLabel: 'Inferiores', sessionSlot: 'manha' }],
        avencaManhaDone: true,
      },
    });
    assert.equal(monPartial.pointsEarned, 4);
    assert.equal(monPartial.missingMandatoryForFloor, true);
    assert.equal(monPartial.status, 'below_floor');

    // Same day with requireMandatoryForFloor=false -> floor_met
    const monFloorNoReq = evaluateDayStatus({
      businessDate: '2027-01-04',
      streakRules: { ...DEFAULT_STREAK_RULES, floorPoints: 3, idealPoints: 7, requireMandatoryForFloor: false },
      moduleRules: mondayRules,
      observations: {
        ...baseObs,
        creatineDone: true,
        workouts: [{ splitLabel: 'Inferiores', sessionSlot: 'manha' }],
        avencaManhaDone: true,
      },
    });
    assert.equal(monFloorNoReq.status, 'floor_met');

    // Complete all mandatory -> ideal_met (Dia Estrela)
    const monStar = evaluateDayStatus({
      businessDate: '2027-01-04',
      streakRules: { ...DEFAULT_STREAK_RULES, floorPoints: 3, idealPoints: 7, requireMandatoryForFloor: true },
      moduleRules: mondayRules,
      observations: {
        ...baseObs,
        creatineDone: true,
        workouts: [
          { splitLabel: 'Inferiores', sessionSlot: 'manha' },
          { splitLabel: 'Superiores', sessionSlot: 'noite' },
        ],
        avencaManhaDone: true,
        avencaNoiteDone: true,
        totalWaterMl: 3200,
      },
    });
    assert.equal(monStar.mandatoryDone, monStar.mandatoryTotal);
    assert.equal(monStar.status, 'ideal_met');
    assert.equal(monStar.companeroDay.dayType, 'double_training');

    // Bonus shields & custom reward calculation
    const bonus = evaluateBonusProgress({
      streakRules: {
        ...DEFAULT_STREAK_RULES,
        bonusShieldEnabled: true,
        bonusIdealDaysForShield: 5,
        maxShields: 3,
        customRewardEnabled: true,
        customRewardTitle: 'Jantar especial',
        customRewardTargetDays: 7,
        customRewardRedeemedCount: 1,
      },
      idealDaysTotal: 14,
      shieldsConsumed: 0,
    });
    assert.equal(bonus.earnedShields, 2);
    assert.equal(bonus.availableShields, 2);
    assert.equal(bonus.idealDaysTowardNextShield, 4);
    assert.equal(bonus.customRewardAvailableDays, 7);
    assert.equal(bonus.customRewardCanRedeem, true);

    // 25) Sprint 5 — Multi-session Academia schedule & Now Banner resolver
    const sundayRest = evaluateDayStatus({
      businessDate: '2027-01-03', // Sunday
      streakRules: DEFAULT_STREAK_RULES,
      moduleRules: mondayRules,
      observations: baseObs,
    });
    assert.equal(sundayRest.isRestDay, true);
    assert.equal(sundayRest.expectedItems.filter((i) => i.actionKind === 'treino').length, 0);

    const banner = resolveNowBanner({
      expectedItems: monPartial.expectedItems,
      currentHhmm: '18:10',
      dayStatus: monPartial.status,
    });
    assert.equal(banner.mode, 'now_mandatory');
    assert.equal(banner.item?.title, 'Treino Noite - Superiores');

    const bannerAllDone = resolveNowBanner({
      expectedItems: monStar.expectedItems.map((i) => ({ ...i, done: true })),
      currentHhmm: '22:00',
      dayStatus: 'ideal_met',
    });
    assert.equal(bannerAllDone.mode, 'all_done');

    // 26) Sprint 5 — Compañero dynamic day-type targets
    const doubleTarget = resolveCompaneroDayTargets({
      businessDate: '2027-01-04', // Monday (2 sessions)
      academiaRule: mondayRules.academia,
      companeroRule: DEFAULT_ALL_MODULE_RULES.companero,
    });
    assert.equal(doubleTarget.dayType, 'double_training');
    assert.equal(doubleTarget.targets.waterMlTarget, 3200);
    assert.equal(doubleTarget.bonusReserveAutoActive, false);

    const weekendTarget = resolveCompaneroDayTargets({
      businessDate: '2027-01-09', // Saturday
      academiaRule: mondayRules.academia,
      companeroRule: DEFAULT_ALL_MODULE_RULES.companero,
    });
    assert.equal(weekendTarget.dayType, 'weekend_rest');
    assert.equal(weekendTarget.bonusReserveAutoActive, true);

    const defaultWeekday = resolveCompaneroDayTargets({
      businessDate: '2027-01-06', // Wednesday (1 session)
      academiaRule: mondayRules.academia,
      companeroRule: DEFAULT_ALL_MODULE_RULES.companero,
    });
    assert.equal(defaultWeekday.dayType, 'default');
    assert.equal(defaultWeekday.targets.dailyKcalBase, 2000);

    // 27) Sprint 5 — Strict admin isolation
    const {
      isAdminAllowedPath,
      requirePersonalUser,
      ADMIN_ACCOUNT_RESTRICTED_CODE,
    } = require(path.join(outDir, 'auth', 'permissions.js'));
    assert.equal(requirePersonalUser({ role: 'admin' }).ok, false);
    assert.equal(requirePersonalUser({ role: 'admin' }).code, ADMIN_ACCOUNT_RESTRICTED_CODE);
    assert.equal(requirePersonalUser({ role: 'admin' }).status, 403);
    assert.equal(requirePersonalUser({ role: 'restricted_resident' }).ok, false);
    assert.equal(requirePersonalUser({ role: 'full_user' }).ok, true);
    assert.equal(isAdminAllowedPath('/ajustes/admin'), true);
    assert.equal(isAdminAllowedPath('/ajustes/dados'), true);
    assert.equal(isAdminAllowedPath('/ajustes/aparencia'), true);
    assert.equal(isAdminAllowedPath('/ajustes/geral'), true);
    assert.equal(isAdminAllowedPath('/ia'), true);
    assert.equal(isAdminAllowedPath('/api/admin/users'), true);
    assert.equal(isAdminAllowedPath('/api/export'), true);
    assert.equal(isAdminAllowedPath('/api/appearance'), true);
    assert.equal(isAdminAllowedPath('/api/system/status'), true);
    assert.equal(isAdminAllowedPath('/api/ai/memory'), true);
    assert.equal(isAdminAllowedPath('/api/settings'), true);
    assert.equal(isAdminAllowedPath('/'), false);
    assert.equal(isAdminAllowedPath('/academia'), false);
    assert.equal(isAdminAllowedPath('/avenca'), false);
    assert.equal(isAdminAllowedPath('/calendario'), false);
    assert.equal(isAdminAllowedPath('/progresso'), false);
    assert.equal(isAdminAllowedPath('/ajustes/regras'), false);
    assert.equal(isAdminAllowedPath('/api/events'), false);
    assert.equal(isAdminAllowedPath('/api/academia'), false);
    assert.equal(isAdminAllowedPath('/api/avenca'), false);
    assert.equal(isAdminAllowedPath('/api/progress'), false);
    assert.equal(isAdminAllowedPath('/api/rules'), false);
    assert.equal(isAdminAllowedPath('/api/calendar'), false);
    assert.equal(isAdminAllowedPath('/api/inara/tasks'), false);

    // 28) Sprint 6 — Availability engine (overnight sleep, day_off_home, vacation_away, busy)
    const {
      evaluateUserAvailability,
      getDefaultUnavailableForInara,
    } = require(path.join(outDir, 'calendar', 'availabilityEngine.js'));

    const sleepSched = {
      id: 's_sleep',
      blockType: 'sleep',
      label: 'Sono',
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      startTime: '23:30',
      endTime: '07:00',
      isActive: true,
    };
    const workSched = {
      id: 's_work',
      blockType: 'work',
      label: 'Expediente',
      daysOfWeek: [1, 2, 3, 4, 5],
      startTime: '09:00',
      endTime: '18:00',
      isActive: true,
    };

    const nightSleep = evaluateUserAvailability({
      nowDate: '2027-01-04',
      nowHhmm: '23:45',
      schedules: [sleepSched, workSched],
      timeOff: [],
      busyEvents: [],
    });
    assert.equal(nightSleep.status, 'sleeping');
    assert.equal(nightSleep.alertsAllowed, false);

    const earlySleep = evaluateUserAvailability({
      nowDate: '2027-01-05',
      nowHhmm: '06:30',
      schedules: [sleepSched, workSched],
      timeOff: [],
      busyEvents: [],
    });
    assert.equal(earlySleep.status, 'sleeping');
    assert.equal(earlySleep.untilHhmm, '07:00');

    const workingNow = evaluateUserAvailability({
      nowDate: '2027-01-04', // Mon
      nowHhmm: '14:00',
      schedules: [sleepSched, workSched],
      timeOff: [],
      busyEvents: [],
    });
    assert.equal(workingNow.status, 'working');
    assert.equal(workingNow.alertsAllowed, false);

    // Day off at home hides work blocks and keeps user AVAILABLE for Inara!
    const dayOffHome = evaluateUserAvailability({
      nowDate: '2027-01-04',
      nowHhmm: '14:00',
      schedules: [sleepSched, workSched],
      timeOff: [
        {
          id: 'to1',
          kind: 'day_off_home',
          title: 'Folga em casa',
          startDate: '2027-01-04',
          endDate: '2027-01-04',
          hideWorkBlocks: true,
          pauseStreak: false,
          unavailableForInara: getDefaultUnavailableForInara('day_off_home'),
        },
      ],
      busyEvents: [],
    });
    assert.equal(getDefaultUnavailableForInara('day_off_home'), false);
    assert.equal(dayOffHome.status, 'available');
    assert.equal(dayOffHome.alertsAllowed, true);

    // Vacation away marks user as away
    const awayVac = evaluateUserAvailability({
      nowDate: '2027-01-04',
      nowHhmm: '14:00',
      schedules: [sleepSched, workSched],
      timeOff: [
        {
          id: 'to2',
          kind: 'vacation_away',
          title: 'Viagem',
          startDate: '2027-01-03',
          endDate: '2027-01-10',
          hideWorkBlocks: true,
          pauseStreak: true,
          unavailableForInara: getDefaultUnavailableForInara('vacation_away'),
        },
      ],
      busyEvents: [],
    });
    assert.equal(awayVac.status, 'away');
    assert.equal(awayVac.alertsAllowed, false);

    // Busy event with blocksInara=true
    const busyEv = evaluateUserAvailability({
      nowDate: '2027-01-09', // Sat
      nowHhmm: '10:30',
      schedules: [sleepSched, workSched],
      timeOff: [],
      busyEvents: [
        {
          id: 'ev1',
          title: 'Consulta médica',
          eventDate: '2027-01-09',
          startTime: '10:00',
          endTime: '11:30',
          blocksInara: true,
        },
      ],
    });
    assert.equal(busyEv.status, 'busy');
    assert.equal(busyEv.untilHhmm, '11:30');

    // 29) Sprint 6 — Recurrence engine (weekly, monthly_day clamping, monthly_last_business_day)
    const {
      expandRecurringItems,
      getLastBusinessDayOfMonth,
      clampDayOfMonth,
    } = require(path.join(outDir, 'calendar', 'recurrence.js'));

    assert.equal(clampDayOfMonth(2027, 2, 31), 28);
    assert.equal(clampDayOfMonth(2028, 2, 31), 29);
    assert.equal(getLastBusinessDayOfMonth(2027, 1), 29); // Jan 31, 2027 is Sun -> Fri 29
    assert.equal(getLastBusinessDayOfMonth(2027, 5), 31); // May 31, 2027 is Mon -> 31
    assert.equal(getLastBusinessDayOfMonth(2027, 10), 29); // Oct 31, 2027 is Sun -> Fri 29

    const expanded = expandRecurringItems(
      [
        {
          id: 'r_nf',
          userId: 'u1',
          title: 'Emitir NF',
          categoryId: null,
          startDate: '2027-01-01',
          endDate: null,
          startTime: '10:00',
          endTime: '11:00',
          recurrenceType: 'monthly_last_business_day',
          recurrenceDays: [],
          recurrenceDayOfMonth: null,
          isActionable: true,
          blocksInara: false,
          isHousehold: false,
          notes: '',
        },
        {
          id: 'r_bill',
          userId: 'u1',
          title: 'Vencimento 31',
          categoryId: null,
          startDate: '2027-01-01',
          endDate: null,
          startTime: null,
          endTime: null,
          recurrenceType: 'monthly_day',
          recurrenceDays: [],
          recurrenceDayOfMonth: 31,
          isActionable: true,
          blocksInara: false,
          isHousehold: false,
          notes: '',
        },
        {
          id: 'r_wk',
          userId: 'u1',
          title: 'Reunião semanal',
          categoryId: null,
          startDate: '2027-01-01',
          endDate: null,
          startTime: '09:00',
          endTime: null,
          recurrenceType: 'weekly',
          recurrenceDays: [1], // Mondays
          recurrenceDayOfMonth: null,
          isActionable: true,
          blocksInara: true,
          isHousehold: false,
          notes: '',
        },
      ],
      [{ itemId: 'r_wk', occurrenceDate: '2027-01-04', status: 'done', completedAt: '2027-01-04T12:00:00Z' }],
      '2027-01-01',
      '2027-03-01'
    );
    assert.ok(expanded.some((e) => e.itemId === 'r_nf' && e.occurrenceDate === '2027-01-29'));
    assert.ok(expanded.some((e) => e.itemId === 'r_bill' && e.occurrenceDate === '2027-02-28'));
    const wkJan4 = expanded.find((e) => e.itemId === 'r_wk' && e.occurrenceDate === '2027-01-04');
    const wkJan11 = expanded.find((e) => e.itemId === 'r_wk' && e.occurrenceDate === '2027-01-11');
    assert.equal(wkJan4?.occurrenceStatus, 'done');
    assert.equal(wkJan11?.occurrenceStatus, 'pending');

    // 30) Sprint 6 — ICS generation, parsing & strict SSRF blocking
    const {
      generateIcsCalendar,
      parseIcsEvents,
      validateExternalIcsUrl,
      buildGoogleCalendarTemplateUrl,
    } = require(path.join(outDir, 'calendar', 'ics.js'));

    const icsOut = generateIcsCalendar(
      [
        { uid: 'u1@hub', title: 'NF Mensal', date: '2027-01-29', startTime: '10:00', endTime: '11:00', description: 'Fechamento' },
        { uid: 'u2@hub', title: 'Dia todo', date: '2027-01-30' },
      ],
      'Teste Hub'
    );
    assert.ok(icsOut.includes('BEGIN:VCALENDAR'));
    assert.ok(icsOut.includes('\r\n'));
    const parsedIcs = parseIcsEvents(
      icsOut +
        'BEGIN:VEVENT\r\nUID:cancel\r\nDTSTART:20270129T150000Z\r\nSUMMARY:Cancelado\r\nSTATUS:CANCELLED\r\nEND:VEVENT\r\n'
    );
    assert.equal(parsedIcs.length, 2);
    assert.equal(parsedIcs[0].title, 'NF Mensal');
    assert.equal(parsedIcs[0].startTime, '10:00');
    assert.equal(parsedIcs[1].isAllDay, true);

    const parsedUtc = parseIcsEvents(
      'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:utc1\r\nDTSTART:20270115T150000Z\r\nDTEND:20270115T160000Z\r\nSUMMARY:Call UTC\r\nEND:VEVENT\r\nEND:VCALENDAR'
    );
    assert.equal(parsedUtc[0].startTime, '12:00'); // UTC-3 BRT

    assert.equal(validateExternalIcsUrl('https://calendar.google.com/calendar/ical/abc/basic.ics').ok, true);
    assert.equal(validateExternalIcsUrl('http://calendar.google.com/basic.ics').ok, false);
    assert.equal(validateExternalIcsUrl('https://localhost/feed.ics').ok, false);
    assert.equal(validateExternalIcsUrl('https://127.0.0.1/feed.ics').ok, false);
    assert.equal(validateExternalIcsUrl('https://10.0.0.1/feed.ics').ok, false);
    assert.equal(validateExternalIcsUrl('https://192.168.1.1/feed.ics').ok, false);
    assert.equal(validateExternalIcsUrl('https://169.254.169.254/latest/meta-data').ok, false);
    assert.equal(validateExternalIcsUrl('https://[::1]/feed.ics').ok, false);

    const gcalUrl = buildGoogleCalendarTemplateUrl({ title: 'Teste', date: '2027-01-29', startTime: '09:00' });
    assert.ok(gcalUrl.startsWith('https://calendar.google.com/calendar/render?'));

    // 31) Sprint 6 — RBAC module permissions, forbidden admin paths & public ICS export route
    const {
      isFullUserForbiddenPath,
      isPublicIcsExportPath,
      requirePersonalModuleAccess,
    } = require(path.join(outDir, 'auth', 'permissions.js'));
    const {
      MODULE_DISABLED_BY_ADMIN_CODE,
      normalizeSystemPolicies,
      validatePinWithPolicies,
    } = require(path.join(outDir, 'auth', 'policies.js'));

    assert.equal(isAdminAllowedPath('/ajustes/seguranca'), true);
    assert.equal(isFullUserForbiddenPath('/ajustes/admin'), true);
    assert.equal(isFullUserForbiddenPath('/ajustes/seguranca'), true);
    assert.equal(isFullUserForbiddenPath('/api/admin/policies'), true);
    assert.equal(isFullUserForbiddenPath('/api/admin/lockouts'), true);
    assert.equal(isFullUserForbiddenPath('/ajustes/calendario'), false);

    assert.equal(isPublicIcsExportPath('/api/calendar/ics/abcdef1234567890abcdef1234567890'), true);
    assert.equal(isPublicIcsExportPath('/api/calendar/ics/feed'), false);
    assert.equal(isPublicIcsExportPath('/api/calendar/ics/sync'), false);
    assert.equal(isPublicIcsExportPath('/api/calendar/ics/short'), false);

    const deniedMod = requirePersonalModuleAccess(
      { role: 'full_user' },
      ['academia', 'leitura'],
      'calendario'
    );
    assert.equal(deniedMod.ok, false);
    assert.equal(deniedMod.status, 403);
    assert.equal(deniedMod.code, MODULE_DISABLED_BY_ADMIN_CODE);

    assert.equal(
      requirePersonalModuleAccess({ role: 'full_user' }, ['academia', 'calendario'], 'calendario').ok,
      true
    );

    const clampedPolicies = normalizeSystemPolicies({ minPinAdmin: 4, minPinUser: 2, lockoutMaxAttempts: 99, sessionDurationDays: 200 });
    assert.equal(clampedPolicies.minPinAdmin, 8);
    assert.equal(clampedPolicies.minPinUser, 6);
    assert.equal(clampedPolicies.lockoutMaxAttempts, 20);
    assert.equal(clampedPolicies.sessionDurationDays, 90);
    assert.equal(validatePinWithPolicies('1234567', 'admin', clampedPolicies).valid, false);
    assert.equal(validatePinWithPolicies('12345678', 'admin', clampedPolicies).valid, true);

    // 32) Sprint 6 — Streak protectedDates preserves streak without spending shields
    const protectedSnap = evaluateStreak({
      events: [
        makeEvent('2027-01-01', 'academia', 3),
        makeEvent('2027-01-01', 'avenca', 2),
        makeEvent('2027-01-02', 'academia', 3),
        makeEvent('2027-01-02', 'avenca', 2),
        // 2027-01-03 has zero events but is protected by time-off (pause_streak = 1)
        makeEvent('2027-01-04', 'academia', 3),
        makeEvent('2027-01-04', 'avenca', 2),
      ],
      settings: makeSettings({ dailyFloor: 4, dailyFullGoal: 7 }),
      logicalToday: '2027-01-05',
      closedDates: [],
      seedStartDate: '2027-01-01',
      historyDays: 7,
      protectedDates: ['2027-01-03'],
    });
    assert.equal(protectedSnap.currentStreak, 3);
    assert.equal(protectedSnap.shields, 0);
    const jan3Summary = protectedSnap.recentDays.find((d) => d.logicalDate === '2027-01-03');
    assert.equal(jan3Summary?.status, 'shielded');
    assert.equal(jan3Summary?.protectedByTimeOff, true);
    assert.equal(jan3Summary?.shieldUsed, false);

    // 33) Sprint 7 — Finances integer-cents math, privacy masking, budgets, household split & recurring clamping
    const {
      formatBRL,
      parseBRLToCents,
      parseMaskedInputToCents,
      formatCentsToMaskedInput,
      splitHouseholdAmountCents,
      computeMonthlyFinancesSummary,
      computeCategoryBudgetProgress,
      projectRecurringBillsForMonth,
    } = require(path.join(outDir, 'finances', 'money.js'));

    assert.equal(parseBRLToCents('1.234,56'), 123456);
    assert.equal(parseBRLToCents('R$ 49,90'), 4990);
    assert.equal(parseBRLToCents('100.50'), 10050);
    assert.equal(parseBRLToCents('-12,34'), -1234);
    assert.equal(parseMaskedInputToCents('1250'), 1250);
    assert.equal(formatCentsToMaskedInput(123456), '1.234,56');
    assert.equal(formatBRL(123456), 'R$ 1.234,56');
    assert.equal(formatBRL(-500), '−R$ 5,00');
    assert.equal(formatBRL(999900, { masked: true }), 'R$ ••••');

    const split3 = splitHouseholdAmountCents(1000, 3);
    assert.equal(split3.sharesCents.reduce((a, b) => a + b, 0), 1000);
    assert.deepEqual(split3.sharesCents, [334, 333, 333]);

    const txSample = [
      { id: 't1', accountId: 'a1', txType: 'income', title: 'Salário', category: 'salario', amountCents: 500000, txDate: '2027-02-05', status: 'paid', isHousehold: false, splitCount: 1, recurringBillId: null, notes: '' },
      { id: 't2', accountId: 'a1', txType: 'expense', title: 'Aluguel', category: 'moradia', amountCents: 200000, txDate: '2027-02-10', status: 'paid', isHousehold: true, splitCount: 2, recurringBillId: 'b_rent', notes: '' },
      { id: 't3', accountId: 'a1', txType: 'expense', title: 'Mercado', category: 'alimentacao', amountCents: 95000, txDate: '2027-02-12', status: 'paid', isHousehold: true, splitCount: 2, recurringBillId: null, notes: '' },
      { id: 't4', accountId: 'a1', txType: 'expense', title: 'Lazer extra', category: 'lazer', amountCents: 45000, txDate: '2027-02-14', status: 'paid', isHousehold: false, splitCount: 1, recurringBillId: null, notes: '' },
    ];
    const finSummary = computeMonthlyFinancesSummary(txSample);
    assert.equal(finSummary.incomeCents, 500000);
    assert.equal(finSummary.expenseCents, 340000);
    assert.equal(finSummary.netCents, 160000);
    assert.equal(finSummary.householdTotalCents, 295000);
    assert.equal(finSummary.householdUserShareCents, 147500);

    const budgetProg = computeCategoryBudgetProgress(
      [
        { id: 'bd1', category: 'alimentacao', monthlyLimitCents: 100000 }, // 95% -> cobalt
        { id: 'bd2', category: 'lazer', monthlyLimitCents: 40000 }, // 113% -> red (over)
        { id: 'bd3', category: 'saude', monthlyLimitCents: 50000 }, // 0% -> green
      ],
      txSample
    );
    assert.equal(budgetProg.find((b) => b.category === 'lazer')?.tone, 'red');
    assert.equal(budgetProg.find((b) => b.category === 'lazer')?.isOverBudget, true);
    assert.equal(budgetProg.find((b) => b.category === 'alimentacao')?.tone, 'cobalt');
    assert.equal(budgetProg.find((b) => b.category === 'saude')?.tone, 'green');

    const bills = [
      { id: 'b_rent', accountId: 'a1', txType: 'expense', title: 'Aluguel', category: 'moradia', amountCents: 200000, dueDay: 10, isHousehold: true, splitCount: 2, isActive: true, notes: '' },
      { id: 'b_31', accountId: 'a1', txType: 'expense', title: 'Fatura 31', category: 'fixo', amountCents: 30000, dueDay: 31, isHousehold: false, splitCount: 1, isActive: true, notes: '' },
    ];
    const feb2027 = projectRecurringBillsForMonth(bills, '2027-02', txSample, '2027-02-26');
    assert.equal(feb2027.find((b) => b.billId === 'b_rent')?.isPaid, true);
    assert.equal(feb2027.find((b) => b.billId === 'b_31')?.dueDate, '2027-02-28');
    assert.equal(feb2027.find((b) => b.billId === 'b_31')?.isDueSoon, true);

    const feb2028 = projectRecurringBillsForMonth(bills, '2028-02', [], '2028-02-01');
    assert.equal(feb2028.find((b) => b.billId === 'b_31')?.dueDate, '2028-02-29');

    // 34) Sprint 7 — Central module registry & RBAC consistency
    const {
      ALL_HUB_MODULE_KEYS,
      HUB_MODULES_REGISTRY,
      HUB_MODULE_MAP,
    } = require(path.join(outDir, 'modules', 'registry.js'));
    const { ALL_PERMISSION_MODULES } = require(path.join(outDir, 'auth', 'policies.js'));

    assert.deepEqual([...ALL_HUB_MODULE_KEYS], [...ALL_PERMISSION_MODULES]);
    assert.equal(HUB_MODULES_REGISTRY.length, 9);
    assert.equal(HUB_MODULE_MAP.layers.maturity, 'awaiting_port');
    assert.equal(HUB_MODULE_MAP.avenca.maturity, 'core');
    assert.equal(HUB_MODULE_MAP.companero.maturity, 'mvp_ready_for_port');
    assert.equal(HUB_MODULE_MAP.financas.maturity, 'core');
    assert.equal(isAdminAllowedPath('/financas'), false);
    assert.equal(isAdminAllowedPath('/api/financas'), false);
    assert.equal(isResidentAllowedPath('/financas'), false);
    assert.equal(isResidentAllowedPath('/api/financas'), false);
    const finDenied = requirePersonalModuleAccess({ role: 'full_user' }, ['academia'], 'financas');
    assert.equal(finDenied.ok, false);
    assert.equal(finDenied.status, 403);
    assert.equal(finDenied.code, MODULE_DISABLED_BY_ADMIN_CODE);

    // 35) Sprint 7 — AI gateway gate, quota block, kill-switch, defensive JSON parser & availability filter
    const {
      evaluateAiGate,
      parseGeminiStructuredJson,
      filterSuggestionsByAvailability,
      sanitizeAiErrorMessage,
    } = require(path.join(outDir, 'ai', 'config.js'));

    const activeCfg = resolveAiConfigFromEnv({
      GEMINI_API_KEY: 'AIzaSyTestSecretKey123456',
      AI_FEATURES_ENABLED: 'true',
    });
    const gateMasterOff = evaluateAiGate({
      config: activeCfg,
      policies: { ai_master_enabled: false, ai_daily_limit_per_user: 12 },
      userAiEnabled: true,
      userDailyLimit: 0,
      usedToday: 0,
    });
    assert.equal(gateMasterOff.allowed, false);
    assert.equal(gateMasterOff.code, 'AI_MASTER_PAUSED');
    assert.equal(gateMasterOff.userMessage.includes('GEMINI_API_KEY'), false);

    const gateQuota = evaluateAiGate({
      config: activeCfg,
      policies: { ai_master_enabled: true, ai_daily_limit_per_user: 12 },
      userAiEnabled: true,
      userDailyLimit: 5,
      usedToday: 5,
    });
    assert.equal(gateQuota.allowed, false);
    assert.equal(gateQuota.code, 'QUOTA_EXCEEDED');
    assert.equal(gateQuota.effectiveLimit, 5);

    const gateNoKey = evaluateAiGate({
      config: resolveAiConfigFromEnv({ AI_FEATURES_ENABLED: 'true' }),
      policies: { ai_master_enabled: true, ai_daily_limit_per_user: 12 },
      userAiEnabled: true,
      userDailyLimit: 0,
      usedToday: 0,
    });
    assert.equal(gateNoKey.allowed, false);
    assert.equal(gateNoKey.userMessage.includes('GEMINI_API_KEY'), false);

    const fencedJson = '```json\n{"headline":"Bom dia","summary":"Tudo sob controle.","suggestions":[{"title":"Lavar louça","moduleKey":"inara","rationale":"Pendente","actionKind":"create_inara_task"},{"title":"Revisar teto alimentar","moduleKey":"financas","rationale":"Perto do limite","actionKind":"mark_done"}]}\n```';
    const parsedAi = parseGeminiStructuredJson(fencedJson);
    assert.equal(parsedAi.headline, 'Bom dia');
    assert.equal(parsedAi.suggestions.length, 2);

    const malformedAi = parseGeminiStructuredJson('resposta sem json válido');
    assert.equal(malformedAi.suggestions.length, 0);
    assert.ok(malformedAi.summary.includes('resposta sem json'));

    for (const blockedStatus of ['sleeping', 'working', 'away']) {
      const filtered = filterSuggestionsByAvailability(parsedAi.suggestions, blockedStatus);
      assert.equal(filtered.blockedCount, 1);
      assert.equal(filtered.kept.length, 1);
      assert.equal(filtered.kept[0].moduleKey, 'financas');
    }

    const freeFilter = filterSuggestionsByAvailability(parsedAi.suggestions, 'available');
    assert.equal(freeFilter.blockedCount, 0);
    assert.equal(freeFilter.kept.length, 2);

    assert.equal(
      sanitizeAiErrorMessage('Falhou com AIzaSyTestSecretKey123456', 'AIzaSyTestSecretKey123456').includes('AIzaSyTest'),
      false
    );

    // 36) Sprint 8A — 16-active Compendium, Interaction Matrix & Playlist Conflict Detector
    const {
      ACTIVES_LIST,
      findActiveIngredient,
    } = require(path.join(outDir, 'avenca', 'activesCompendium.js'));
    const {
      evaluateActivesPair,
      detectPlaylistChemicalConflicts,
      buildCanonicalInteractionPromptDirectives,
    } = require(path.join(outDir, 'avenca', 'interactionMatrix.js'));

    assert.equal(ACTIVES_LIST.length, 16);
    assert.equal(findActiveIngredient('Nano Retinol')?.id, 'retinol');
    assert.equal(findActiveIngredient('Matrixyl 3000')?.id, 'peptideos_matrixyl');
    assert.equal(evaluateActivesPair('retinol', 'acido_glicolico').relation, 'conflict');
    assert.equal(evaluateActivesPair('retinol', 'benzoila').relation, 'conflict');
    assert.equal(evaluateActivesPair('peptideos_matrixyl', 'acido_glicolico').relation, 'caution');
    assert.equal(evaluateActivesPair('niacinamida', 'vitamina_c').relation, 'caution');
    assert.equal(evaluateActivesPair('vitamina_c', 'filtros_uv').relation, 'synergy');
    assert.equal(evaluateActivesPair('ceramidas', 'retinol').relation, 'synergy');
    assert.ok(buildCanonicalInteractionPromptDirectives().includes('GROUNDING ANTI-ALUCINACAO'));

    const plConflictReport = detectPlaylistChemicalConflicts([
      { id: 'p1', name: 'Sérum Retinol', intensityLevel: 3, keyActives: ['retinol'] },
      { id: 'p2', name: 'Tônico Glicólico', intensityLevel: 3, keyActives: ['acido_glicolico'] },
      { id: 'p3', name: 'Sérum Vitamina C', intensityLevel: 2, keyActives: ['vitamina_c'] },
    ]);
    assert.equal(plConflictReport.hasConflicts, true);
    assert.ok(plConflictReport.conflicts.some((c) => c.code === 'multiple_level_3'));
    assert.ok(plConflictReport.conflicts.some((c) => c.code === 'retinoid_acid_conflict'));
    assert.ok(plConflictReport.conflicts.some((c) => c.code === 'retinoid_or_l3_with_vitc'));

    // 37) Sprint 8A — Clinical Guard (SOS + Event Prep <= 5d + Barrier Backup Injection) & 24h Post-Shave Zonal Lock
    const {
      getGuardianPersona,
      getPlantStage,
      isPostShaveLockActive,
      buildRoutineForSession,
      getProductPaoStatus,
      computeBottleFillRatio,
      VITALITY_POINTS,
    } = require(path.join(outDir, 'avenca', 'clinicalEngine.js'));

    assert.equal(getGuardianPersona(new Date(), 8).name, 'Araci');
    assert.equal(getGuardianPersona(new Date(), 21).name, 'Jaci');
    assert.equal(getGuardianPersona(new Date(), 3).name, 'Jaci');
    assert.equal(getPlantStage(0, false), 'seed');
    assert.equal(getPlantStage(3, false), 'sprout');
    assert.equal(getPlantStage(8, false), 'growing');
    assert.equal(getPlantStage(12, false), 'radiant');
    assert.equal(getPlantStage(15, true), 'thirsty');
    assert.equal(VITALITY_POINTS.morning_routine, 30);
    assert.equal(VITALITY_POINTS.night_routine, 40);
    assert.equal(VITALITY_POINTS.unassisted_checkin, 12);
    assert.equal(VITALITY_POINTS.spf_boost, 15);
    assert.equal(VITALITY_POINTS.full_day_bonus, 15);

    const shavedNow = new Date('2027-01-02T12:00:00.000Z');
    const shaved10hAgo = '2027-01-02T02:00:00.000Z';
    const shaved25hAgo = '2027-01-01T11:00:00.000Z';
    assert.equal(isPostShaveLockActive({ chin_jaw: 'shaved' }, shaved10hAgo, shavedNow), true);
    assert.equal(isPostShaveLockActive({ chin_jaw: 'shaved' }, shaved25hAgo, shavedNow), false);
    assert.equal(isPostShaveLockActive({ chin_jaw: 'folliculitis' }, null, shavedNow), true);

    const makeAvencaProd = (overrides) => ({
      id: 'p_x',
      userId: 'u1',
      name: 'Produto',
      brand: '',
      category: 'serum',
      bottleStyle: 'dropper',
      bottleTone: 'cobalt',
      status: 'active',
      openedAt: '2027-01-01',
      expiresAt: null,
      restockCount: 0,
      notes: '',
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:00Z',
      volume: '30ml',
      bodyZone: 'face',
      accentColor: null,
      activeIngredient: '',
      keyActives: [],
      usagePeriod: ['daily'],
      intensityLevel: 1,
      intensityPendingAi: false,
      waitTimeSeconds: 0,
      inRoutine: true,
      usageCount: 0,
      paoMonths: 12,
      isHolyGrail: false,
      isShared: false,
      quarantined: false,
      incompatibleReason: '',
      incompatibleAt: null,
      restockedAt: null,
      ...overrides,
    });

    const benchSample = [
      makeAvencaProd({ id: 'p_spf', name: 'Protetor FPS 50', category: 'protetor', bottleStyle: 'tube', keyActives: ['filtros_uv'], intensityLevel: 1 }),
      makeAvencaProd({ id: 'p_ret', name: 'Retinol Noturno', category: 'serum', keyActives: ['retinol'], intensityLevel: 3, waitTimeSeconds: 120 }),
      makeAvencaProd({ id: 'p_cleanser', name: 'Gel de Limpeza', category: 'limpeza', bottleStyle: 'pump', intensityLevel: 1 }),
      makeAvencaProd({ id: 'p_backup', name: 'Creme Ceramidas Backup', category: 'hidratante', bottleStyle: 'jar', keyActives: ['ceramidas', 'pantenol'], intensityLevel: 1, inRoutine: false }),
      makeAvencaProd({ id: 'p_q', name: 'Ácido Quarentena', category: 'acido', keyActives: ['acido_glicolico'], intensityLevel: 3, quarantined: true }),
    ];

    // Physiological ordering + SOS guard + barrier backup auto-injection
    const sosSession = buildRoutineForSession({
      shift: 'noite',
      products: benchSample,
      todayCustomProductIds: ['p_spf', 'p_ret', 'p_cleanser', 'p_q'],
      todayWeekday: 5,
      sosCrisis: { id: 'sos1', userId: 'u1', isActive: true, targetZone: 'face', reason: 'Ardência', dayCurrent: 1, dayTotal: 5, startedAt: '2027-01-01T00:00:00Z', resolvedAt: null },
      today: '2027-01-02',
      now: shavedNow,
    });
    assert.equal(sosSession.guard.active, true);
    assert.equal(sosSession.guard.mode, 'sos');
    assert.equal(sosSession.guard.suspendedProducts.some((p) => p.id === 'p_ret'), true);
    assert.equal(sosSession.guard.injectedBackup?.id, 'p_backup');
    assert.equal(sosSession.items.some((i) => i.product.id === 'p_q'), false);
    assert.deepEqual(
      sosSession.items.map((i) => i.product.category),
      ['limpeza', 'hidratante', 'protetor']
    );

    // Event prep <= 5d suspends Level 3 + Post-shave Zonal Lock warns on strong L2
    const vitCProd = makeAvencaProd({ id: 'p_vitc', name: 'Vitamina C 15%', category: 'serum', keyActives: ['vitamina_c'], intensityLevel: 2 });
    const eventSession = buildRoutineForSession({
      shift: 'manha',
      products: [...benchSample, vitCProd],
      todayCustomProductIds: ['p_ret', 'p_vitc', 'p_cleanser'],
      todayWeekday: 5,
      eventPrep: { active: true, eventTitle: 'Casamento', eventDate: '2027-01-06' },
      faceZones: { chin_jaw: 'shaved' },
      shavedAt: shaved10hAgo,
      today: '2027-01-02',
      now: shavedNow,
    });
    assert.equal(eventSession.guard.mode, 'event_prep');
    assert.equal(eventSession.guard.suspendedProducts.some((p) => p.id === 'p_ret'), true);
    assert.equal(eventSession.postShaveLockActive, true);
    assert.ok(eventSession.items.find((i) => i.product.id === 'p_vitc')?.zonalLockWarning);

    // 38) Sprint 8A — PAO + Oxidation Alert + Bottle Fill Ratio
    const paoVitC = getProductPaoStatus('2026-10-01', 3, ['vitamina_c'], '2026-12-20');
    assert.equal(paoVitC.status, 'expiring_soon');
    assert.equal(paoVitC.oxidationAlert, true);
    assert.equal(getProductPaoStatus('2026-01-01', 6, [], '2027-01-02').status, 'expired');
    assert.equal(computeBottleFillRatio('30ml', 'dropper', 0), 1);
    assert.equal(computeBottleFillRatio('30ml', 'dropper', 30), 0.5);
    assert.equal(computeBottleFillRatio('30ml', 'dropper', 999), 0.08);

    // 39) Sprint 8A — Purchase Advisor Anti-Hallucination Grounding & Missing Actives Radar
    const {
      evaluateCandidateProduct,
      applyGeminiPurchaseGrounding,
      computeMissingActivesRadar,
    } = require(path.join(outDir, 'avenca', 'purchaseAdvisor.js'));

    const detGlicolicoRosacea = evaluateCandidateProduct({
      candidate: { name: 'Tônico Glicólico 8%', texture: 'aquagel_serum', actives: ['acido_glicolico'] },
      profile: { skinType: 'mista', suspectedConditions: ['rosacea'], faceZones: { forehead: 'stable', eyes: 'stable', nose: 'stable', cheeks: 'stable', upper_lip: 'stable', chin_jaw: 'stable', neck: 'stable' } },
      products: [
        makeAvencaProd({ id: 'p_r', name: 'Retinol', keyActives: ['retinol'], intensityLevel: 3 }),
        makeAvencaProd({ id: 'p_old_g', name: 'Glicólico Antigo', keyActives: ['acido_glicolico'], quarantined: true, incompatibleReason: 'Ardeu muito' }),
      ],
      medications: [],
    });
    assert.equal(detGlicolicoRosacea.verdict, 'avoid');
    assert.ok(detGlicolicoRosacea.cabinetConflicts.length >= 1);
    assert.ok(detGlicolicoRosacea.quarantineWarnings.length === 1);

    // AI tries to hallucinate 'approved' -> grounding MUST block downgrade and preserve conflicts
    const grounded = applyGeminiPurchaseGrounding(detGlicolicoRosacea, {
      verdict: 'approved',
      insight: 'Pode usar sem problemas!',
    });
    assert.equal(grounded.verdict, 'avoid');
    assert.equal(grounded.cabinetConflicts.length, detGlicolicoRosacea.cabinetConflicts.length);
    assert.equal(grounded.quarantineWarnings.length, detGlicolicoRosacea.quarantineWarnings.length);

    const detCaution = evaluateCandidateProduct({
      candidate: { name: 'Creme Denso Vitamina C', texture: 'creme_denso', actives: ['vitamina_c'] },
      profile: { skinType: 'oleosa', suspectedConditions: [], faceZones: { forehead: 'stable', eyes: 'stable', nose: 'stable', cheeks: 'stable', upper_lip: 'stable', chin_jaw: 'stable', neck: 'stable' } },
      products: [],
      medications: [],
    });
    assert.equal(detCaution.verdict, 'caution');
    assert.equal(applyGeminiPurchaseGrounding(detCaution, { verdict: 'approved', insight: 'ok' }).verdict, 'caution');

    const radarGaps = computeMissingActivesRadar({
      products: [makeAvencaProd({ id: 'p_cl', name: 'Gel Limpeza', category: 'limpeza' })],
      skinType: 'mista',
      suspectedConditions: ['rosacea'],
    });
    assert.ok(radarGaps.some((g) => g.activeId === 'filtros_uv'));
    assert.ok(radarGaps.some((g) => g.activeId === 'acido_azelaico'));

    // 40) Sprint 8A — Hotfix #2: Inara AI suggestion creates task with 'todo' status (not 'pending')
    const { DEFAULT_INARA_SUGGESTION_TASK_STATUS } = require(path.join(outDir, 'ai', 'config.js'));
    assert.equal(DEFAULT_INARA_SUGGESTION_TASK_STATUS, 'todo');
    const inaraSugRouteSource = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/ai/suggestions/[id]/route.ts'),
      'utf8'
    );
    assert.equal(inaraSugRouteSource.includes("'pending', 'normal'"), false);
    assert.equal(inaraSugRouteSource.includes('DEFAULT_INARA_SUGGESTION_TASK_STATUS'), true);

    // 41) Sprint 8B — extractClinicalTags (strict menstruates=false exclusion) & evaluateEventPrep
    const { extractClinicalTags, evaluateEventPrep } = require(
      path.join(outDir, 'avenca', 'clinicalTriage.js')
    );
    const tagsNoCycle = extractClinicalTags({
      text: 'Ardência após banho quente e lâmina no queixo; ciclo tpm menstrual mencionado',
      menstruates: false,
      sensoryState: 'sede_extrema',
    });
    assert.ok(tagsNoCycle.includes('#BarreiraSensibilizada'));
    assert.ok(tagsNoCycle.includes('#BanhoQuente'));
    assert.ok(tagsNoCycle.includes('#AtritoLaminaQueixo'));
    assert.ok(tagsNoCycle.includes('#TEWLElevada'));
    assert.equal(
      tagsNoCycle.some((t) => /ciclo|menstrua/i.test(t)),
      false
    );

    const tagsWithCycle = extractClinicalTags({
      text: 'Oscilação na fase lútea do ciclo',
      menstruates: true,
    });
    assert.ok(tagsWithCycle.includes('#OscilacaoCiclica'));

    const evShieldOn = evaluateEventPrep(
      { active: true, eventTitle: 'Casamento', eventDate: '2027-01-05', focusNote: 'Viço' },
      '2027-01-02'
    );
    assert.equal(evShieldOn.daysUntil, 3);
    assert.equal(evShieldOn.clinicalShieldActive, true);

    // 42) Sprint 8B — computePendingForms & evaluateWellnessMissions
    const { computePendingForms, evaluateWellnessMissions } = require(
      path.join(outDir, 'avenca', 'assessmentsEngine.js')
    );
    const pendingMale = computePendingForms(
      { menstruates: false, masterAnamnesis: { primary_goal: 'barreira_calma' } },
      [
        {
          id: 'a1',
          userId: 'u1',
          kind: 'master_anamnesis',
          title: 'Anamnese',
          summary: '',
          metrics: {},
          guardianReport: { diagnosticoBarreira: '', planoAcao7Dias: [], alertasQuimicos: [] },
          acceptedCultivationPact: true,
          submittedAt: '2025-12-01T10:00:00.000Z',
          createdAt: '2025-12-01T10:00:00.000Z',
        },
        {
          id: 'a2',
          userId: 'u1',
          kind: 'monthly_dossier',
          title: 'Dossiê',
          summary: '',
          metrics: {},
          guardianReport: { diagnosticoBarreira: '', planoAcao7Dias: [], alertasQuimicos: [] },
          acceptedCultivationPact: true,
          submittedAt: '2027-01-01T10:00:00.000Z',
          createdAt: '2027-01-01T10:00:00.000Z',
        },
      ],
      '2027-01-02'
    );
    // weekly waived by monthly_dossier < 7d; cycle_28d hidden because menstruates=false; master_anamnesis overdue (>365d)
    assert.equal(pendingMale.some((p) => p.kind === 'weekly'), false);
    assert.equal(pendingMale.some((p) => p.kind === 'cycle_28d'), false);
    assert.equal(pendingMale.some((p) => p.kind === 'master_anamnesis'), true);

    const pendingCycleUser = computePendingForms(
      { menstruates: true, masterAnamnesis: { primary_goal: 'viço' } },
      [],
      '2027-01-02'
    );
    assert.equal(pendingCycleUser.some((p) => p.kind === 'cycle_28d'), true);
    assert.equal(pendingCycleUser.some((p) => p.kind === 'weekly'), true);

    const missionsDone = evaluateWellnessMissions({
      sleepHours: 7.5,
      waterLiters: 2.2,
      spfCountToday: 1,
      routineDoneToday: true,
    });
    assert.equal(missionsDone.find((m) => m.missionKey === 'mission-sleep')?.completed, true);
    assert.equal(missionsDone.find((m) => m.missionKey === 'mission-water')?.completed, true);
    const missionsIncomplete = evaluateWellnessMissions({
      sleepHours: 6,
      waterLiters: 1.5,
    });
    assert.equal(missionsIncomplete.find((m) => m.missionKey === 'mission-sleep')?.completed, false);
    assert.equal(missionsIncomplete.find((m) => m.missionKey === 'mission-water')?.completed, false);

    // 43) Sprint 8B — computeAvencaStats (real D1 aggregation, zero fake seed)
    const { computeAvencaStats } = require(path.join(outDir, 'avenca', 'statsEngine.js'));
    const emptyStats = computeAvencaStats([], [], [], 'week', '2027-01-02');
    assert.equal(emptyStats.totalPoints, 0);
    assert.equal(emptyStats.assistedSessions, 0);
    assert.equal(emptyStats.adherencePct, 0);

    const realStats = computeAvencaStats(
      [
        {
          id: 'vl1',
          userId: 'u1',
          actionType: 'morning_routine',
          points: 30,
          loggedDate: '2027-01-02',
          habitEventId: 'he1',
          createdAt: '2027-01-02T10:00:00.000Z',
        },
        {
          id: 'vl2',
          userId: 'u1',
          actionType: 'spf_boost',
          points: 15,
          loggedDate: '2027-01-02',
          habitEventId: null,
          createdAt: '2027-01-02T14:00:00.000Z',
        },
      ],
      [
        {
          id: 'al1',
          userId: 'u1',
          businessDate: '2027-01-02',
          shift: 'manha',
          completedAt: '2027-01-02T10:00:00.000Z',
          notes: '',
          habitEventId: 'he1',
        },
      ],
      [makeAvencaProd({ id: 'p_top', name: 'Protetor Top', usageCount: 14 })],
      'week',
      '2027-01-02'
    );
    assert.equal(realStats.totalPoints, 45);
    assert.equal(realStats.assistedSessions, 1);
    assert.equal(realStats.spfBoosts, 1);
    assert.equal(realStats.topProducts[0]?.id, 'p_top');

    // 44) Sprint 8B — buildLabNotifications (PAO expired, SOS, EventPrep<=5d, read filtering)
    const { buildLabNotifications } = require(path.join(outDir, 'avenca', 'labNotifications.js'));
    const notifResult = buildLabNotifications(
      {
        menstruates: false,
        cyclePhase: 'folicular',
        eventPrep: { active: true, eventTitle: 'Formatura', eventDate: '2027-01-04', focusNote: '' },
        readNotificationIds: ['sos-active-sos1'],
      },
      [
        makeAvencaProd({
          id: 'p_exp',
          name: 'Vitamina C Oxidada',
          openedAt: '2025-01-01',
          paoMonths: 6,
          keyActives: ['vitamina_c'],
        }),
      ],
      pendingCycleUser.filter((p) => p.kind === 'weekly'),
      {
        id: 'sos1',
        userId: 'u1',
        isActive: true,
        targetZone: 'face',
        reason: 'Barreira sensibilizada',
        dayCurrent: 1,
        dayTotal: 5,
        startedAt: '2027-01-02T09:00:00.000Z',
        resolvedAt: null,
      },
      '2027-01-02'
    );
    assert.ok(notifResult.allNotices.some((n) => n.id === 'sos-active-sos1' && n.read === true));
    assert.ok(notifResult.unreadNotices.some((n) => n.id === 'pao-exp-p_exp'));
    assert.ok(notifResult.unreadNotices.some((n) => n.id === 'event-2027-01-04-shield'));

    // 45) Sprint 8.5 — Product catalog search (accent-insensitive, brand/name/active)
    const {
      AVENCA_PRODUCT_CATALOG,
      searchProductCatalog,
    } = require(path.join(outDir, 'avenca', 'productCatalog.js'));
    assert.ok(AVENCA_PRODUCT_CATALOG.length >= 35);
    const principiaMatches = searchProductCatalog('principia');
    assert.ok(principiaMatches.length >= 5);
    const glicolicoMatches = searchProductCatalog('glicolico');
    assert.ok(glicolicoMatches.length >= 3);
    const ceramidasMatches = searchProductCatalog('ceramidas');
    assert.ok(ceramidasMatches.some((p) => p.brand === 'CeraVe'));
    for (const item of AVENCA_PRODUCT_CATALOG) {
      assert.ok(item.id && item.name && item.brand && item.volume);
      assert.ok([1, 2, 3].includes(item.intensityLevel));
      assert.ok([3, 6, 12].includes(item.paoMonths));
    }

    // 46) Sprint 8.5 — deriveBottleToneFromHex maps bottle swatches to valid D1 CHECK tones
    const {
      deriveBottleToneFromHex,
      productAppliesToShift,
    } = require(path.join(outDir, 'avenca', 'clinicalEngine.js'));
    const VALID_D1_TONES = new Set(['cobalt', 'green', 'red', 'amber', 'cream', 'ink']);
    for (const hex of [
      '#F2ECE1',
      '#1248C8',
      '#1A3626',
      '#C48B3B',
      '#6E2633',
      '#6D3B7D',
      '#1F3A5F',
      '#B85D3B',
      '#D98CA3',
      '#1E242B',
      null,
    ]) {
      assert.ok(VALID_D1_TONES.has(deriveBottleToneFromHex(hex)));
    }
    assert.equal(deriveBottleToneFromHex('#F2ECE1'), 'cream');
    assert.equal(deriveBottleToneFromHex('#1E242B'), 'ink');
    assert.equal(deriveBottleToneFromHex('#1A3626'), 'green');
    assert.equal(deriveBottleToneFromHex('#1248C8'), 'cobalt');

    // 47) Sprint 8.5 — Simplified turns (day, night, both, occasional []) + legacy compatibility
    assert.equal(productAppliesToShift([], 'manha'), false);
    assert.equal(productAppliesToShift([], 'noite'), false);
    assert.equal(productAppliesToShift(['occasional'], 'manha'), false);
    assert.equal(productAppliesToShift(['day'], 'manha'), true);
    assert.equal(productAppliesToShift(['day'], 'noite'), false);
    assert.equal(productAppliesToShift(['night'], 'noite'), true);
    assert.equal(productAppliesToShift(['night'], 'manha'), false);
    assert.equal(productAppliesToShift(['day', 'night'], 'manha'), true);
    assert.equal(productAppliesToShift(['day', 'night'], 'noite'), true);
    assert.equal(productAppliesToShift(['daily'], 'manha'), true);
    assert.equal(productAppliesToShift(['morning'], 'manha'), true);

    const turnsProducts = [
      makeAvencaProd({ id: 'p_day', name: 'Sérum Dia', usagePeriod: ['day'], inRoutine: true }),
      makeAvencaProd({ id: 'p_night', name: 'Sérum Noite', usagePeriod: ['night'], inRoutine: true }),
      makeAvencaProd({ id: 'p_occ', name: 'Máscara Ocasional', usagePeriod: [], inRoutine: true }),
      makeAvencaProd({ id: 'p_legacy', name: 'Limpeza Diária', category: 'limpeza', usagePeriod: ['daily'], inRoutine: true }),
    ];
    const dayRoutine = buildRoutineForSession({
      shift: 'manha',
      products: turnsProducts,
      todayWeekday: 5,
      today: '2027-01-02',
    });
    assert.deepEqual(
      dayRoutine.items.map((i) => i.product.id),
      ['p_legacy', 'p_day']
    );
    const nightRoutine = buildRoutineForSession({
      shift: 'noite',
      products: turnsProducts,
      todayWeekday: 5,
      today: '2027-01-02',
    });
    assert.deepEqual(
      nightRoutine.items.map((i) => i.product.id),
      ['p_legacy', 'p_night']
    );

    // 48) Sprint 8.5 — Declarative themeKey, subNav, quickActions & pathname matcher in registry
    const { findActiveModuleByPathname } = require(path.join(outDir, 'modules', 'registry.js'));
    const avencaReg = HUB_MODULE_MAP.avenca;
    assert.equal(avencaReg.themeKey, 'avenca');
    assert.equal(avencaReg.subNav.length, 7);
    assert.equal(avencaReg.subNav.filter((i) => i.primary).length, 4);
    assert.equal(avencaReg.quickActions.length, 4);
    assert.equal(findActiveModuleByPathname('/avenca')?.key, 'avenca');
    assert.equal(findActiveModuleByPathname('/avenca/bancada')?.key, 'avenca');
    assert.equal(findActiveModuleByPathname('/apps'), null);
    assert.equal(findActiveModuleByPathname('/'), null);

    // 49) Sprint 9A — Inara Round-Robin fairness, repetition penalty & away tie-breaker
    const { selectFairResident } = require(path.join(outDir, 'inara', 'roundRobin.js'));
    const rrNow = new Date('2027-01-02T12:00:00.000Z');
    const rrPick = selectFairResident({
      residents: [
        { userId: 'u_ana', displayName: 'Ana', availabilityStatus: 'available' },
        { userId: 'u_bia', displayName: 'Bia', availabilityStatus: 'available' },
        { userId: 'u_leo', displayName: 'Leo', availabilityStatus: 'away' },
      ],
      recentTasks: [
        {
          id: 't1',
          title: 'Lavar louça do jantar',
          boardStatus: 'done',
          weight: 2,
          assignedToUserId: 'u_ana',
          completedByUserId: 'u_ana',
          createdAt: '2027-01-01T12:00:00.000Z',
          completedAt: '2027-01-01T18:00:00.000Z',
        },
        {
          id: 't2',
          title: 'Limpar banheiro social',
          boardStatus: 'todo',
          weight: 3,
          assignedToUserId: 'u_bia',
          createdAt: '2027-01-01T10:00:00.000Z',
        },
      ],
      candidateTitle: 'Lavar louça do almoço',
      now: rrNow,
    });
    // Ana has 2*1 + 10 (shared 'lavar' + 'louca') = 12; Bia has 3*2 = 6; Leo is away (+100)
    assert.equal(rrPick.selected?.userId, 'u_bia');

    // 50) Sprint 9A — Inara Settlement exact cents, greedy plan & parseCurrencyToCents
    const {
      computeHouseSettlement,
      parseCurrencyToCents,
    } = require(path.join(outDir, 'inara', 'settlement.js'));
    assert.equal(parseCurrencyToCents('R$ 1.250,50'), 125050);
    assert.equal(parseCurrencyToCents('45,90'), 4590);
    assert.equal(parseCurrencyToCents('120'), 12000);
    const plan = computeHouseSettlement({
      members: [
        { userId: 'u1', displayName: 'Ana' },
        { userId: 'u2', displayName: 'Bia' },
        { userId: 'u3', displayName: 'Leo' },
      ],
      expenses: [
        {
          id: 'e1',
          description: 'Mercado',
          amountCents: 10000, // 3334 + 3333 + 3333
          expenseType: 'collective',
          paidByUserId: 'u1',
          status: 'pending',
        },
      ],
    });
    assert.equal(plan.totalPendingCents, 10000);
    assert.equal(
      plan.balances.reduce((acc, b) => acc + b.netCents, 0),
      0
    );
    assert.equal(plan.transfers.length, 2);

    // 51) Sprint 9A — Telegram HTML escaping, chunking, personaPrompt & anti-raw-JSON guard
    const {
      escapeTelegramHtml,
      chunkTelegramText,
    } = require(path.join(outDir, 'inara', 'telegramClient.js'));
    assert.equal(
      escapeTelegramHtml('Oi @user_name <script>alert(1)</script> & cia'),
      'Oi @user_name &lt;script&gt;alert(1)&lt;/script&gt; &amp; cia'
    );
    const longMsg = 'a '.repeat(2500);
    const chunks = chunkTelegramText(longMsg, 4000);
    assert.equal(chunks.length, 2);
    assert.ok(chunks.every((c) => c.length <= 4000));

    const {
      buildInaraSystemPrompt,
      parseInaraModelResponse,
    } = require(path.join(outDir, 'inara', 'personaPrompt.js'));
    for (const mode of ['acolhedora', 'sindica', 'relutante']) {
      const prompt = buildInaraSystemPrompt({
        personaMode: mode,
        sarcasmLevel: 2,
        houseAddress: 'Rua A, 10',
        houseRules: 'Sem som alto após 22h',
        customPersonaNotes: '',
        senderName: 'Ana',
        senderUserId: 'u1',
        personalContext: '',
        foodRestrictions: '',
        residentsList: [{ userId: 'u1', displayName: 'Ana' }],
        openTasks: [],
        pendingShopping: [],
        recentHistory: [],
        todayIso: '2027-01-02',
        nowHhmm: '10:00',
      });
      assert.ok(prompt.includes('CONTRATO DE RESPOSTA JSON ESTRITO'));
    }
    const brokenJsonParsed = parseInaraModelResponse('{"reply": {"nested": true}, "actions": []}');
    assert.equal(brokenJsonParsed.parseError, true);
    assert.ok(!brokenJsonParsed.reply.startsWith('{'));
    const rawJsonString = parseInaraModelResponse('{"invalid_json": ');
    assert.equal(rawJsonString.parseError, true);
    assert.ok(!rawJsonString.reply.startsWith('{'));

    // 52) Sprint 9A — Brazilian + Araguari-MG holidays
    const { getHolidayForDate } = require(path.join(outDir, 'inara', 'holidays.js'));
    assert.equal(getHolidayForDate('2027-08-06')?.scope, 'municipal');
    assert.equal(getHolidayForDate('2027-08-28')?.scope, 'municipal');
    assert.equal(getHolidayForDate('2027-03-26')?.name, 'Sexta-Feira Santa');

    // 53) Sprint 9A — Atomic confirmation, update_id dedupe & proactive routine availability gate
    const {
      resolvePendingActionAtomic,
      dedupeTelegramUpdate,
      verifyTelegramSecretToken,
      shouldSendProactiveToStatus,
    } = require(path.join(outDir, 'inara', 'telegramGuards.js'));

    assert.equal(verifyTelegramSecretToken('abc123', 'abc123'), true);
    assert.equal(verifyTelegramSecretToken('abc123', 'abc124'), false);
    assert.equal(shouldSendProactiveToStatus('ociosidade', 'sleeping'), false);
    assert.equal(shouldSendProactiveToStatus('ociosidade', 'working'), false);
    assert.equal(shouldSendProactiveToStatus('ociosidade', 'away'), false);
    assert.equal(shouldSendProactiveToStatus('ociosidade', 'available'), true);
    assert.equal(shouldSendProactiveToStatus('bom_dia', 'sleeping'), false);
    assert.equal(shouldSendProactiveToStatus('bom_dia', 'available'), true);

    const seenUpdates = new Set();
    const pendingStore = new Map([
      [
        'ipa_1',
        {
          id: 'ipa_1',
          user_id: 'u1',
          telegram_user_id: '999',
          intent: 'expense_create',
          summary_text: 'Mercado R$ 50,00',
          payload_json: '{"description":"Mercado","amountCents":5000}',
          status: 'pending',
          expires_at: '2099-01-01T00:00:00.000Z',
        },
      ],
    ]);
    const fakeDb = {
      prepare(sql) {
        return {
          bind(...args) {
            return {
              async run() {
                if (sql.includes('inara_tg_updates')) {
                  const uid = args[0];
                  if (seenUpdates.has(uid)) return { success: true, meta: { changes: 0 } };
                  seenUpdates.add(uid);
                  return { success: true, meta: { changes: 1 } };
                }
                if (sql.includes('UPDATE inara_pending_actions')) {
                  const [decision, , actionId, tgUid] = args;
                  const row = pendingStore.get(actionId);
                  if (!row || row.status !== 'pending' || row.telegram_user_id !== tgUid) {
                    return { success: true, meta: { changes: 0 } };
                  }
                  row.status = decision;
                  return { success: true, meta: { changes: 1 } };
                }
                return { success: true, meta: { changes: 0 } };
              },
              async first() {
                if (sql.includes('FROM inara_pending_actions')) {
                  return pendingStore.get(args[0]) ?? null;
                }
                return null;
              },
            };
          },
        };
      },
    };
    assert.equal(await dedupeTelegramUpdate(fakeDb, { update_id: 777 }), true);
    assert.equal(await dedupeTelegramUpdate(fakeDb, { update_id: 777 }), false);
    const firstClick = await resolvePendingActionAtomic(fakeDb, {
      actionId: 'ipa_1',
      decision: 'approved',
      telegramUserId: '999',
    });
    assert.equal(firstClick.ok, true);
    const doubleClick = await resolvePendingActionAtomic(fakeDb, {
      actionId: 'ipa_1',
      decision: 'approved',
      telegramUserId: '999',
    });
    assert.equal(doubleClick.ok, false);

    // Loading screen timing + boot script
    const {
      resolveLoadingDelay,
      isLoadingSlow,
      sanitizeHexColor,
      LOADING_SLOW_AFTER_MS,
    } = require(path.join(outDir, 'ui', 'loadingTiming.js'));
    assert.equal(resolveLoadingDelay('fullscreen'), 0);
    assert.equal(resolveLoadingDelay('panel'), 0);
    assert.equal(resolveLoadingDelay('panel', 0), 0);
    assert.equal(resolveLoadingDelay('fullscreen', 300), 300);
    assert.equal(resolveLoadingDelay('panel', -5), 0);
    assert.equal(LOADING_SLOW_AFTER_MS, 9000);
    assert.equal(isLoadingSlow(8999), false);
    assert.equal(isLoadingSlow(9000), true);
    assert.equal(sanitizeHexColor('#FAF2E3'), '#FAF2E3');
    assert.equal(sanitizeHexColor('red; background:url(x)'), null);
    assert.equal(sanitizeHexColor(42), null);

    const vm = require('node:vm');
    const {
      buildAppearanceBootScript,
      serializeInlineScriptValue,
    } = require(path.join(outDir, 'appearance', 'bootScript.js'));
    const { APPEARANCE_CACHE_KEY } = require(path.join(outDir, 'appearance', 'presets.js'));
    assert.equal(
      serializeInlineScriptValue('</script><script>&\u2028'),
      '"\\u003c/script\\u003e\\u003cscript\\u003e\\u0026\\u2028"'
    );
    function runBoot(cacheValue) {
      const props = {};
      const ctx = {
        localStorage: { getItem: (k) => (k === APPEARANCE_CACHE_KEY ? cacheValue : null) },
        document: { documentElement: { style: { setProperty: (k, v) => (props[k] = v) } } },
      };
      vm.runInNewContext(buildAppearanceBootScript(), ctx);
      return props;
    }
    assert.equal(runBoot(JSON.stringify({ palettePreset: 'botanical', customColors: {} }))['--bg-canvas'], '#F4F5EE');
    assert.equal(runBoot(JSON.stringify({ palettePreset: 'botanical', customColors: { bgCanvas: '#112233' } }))['--bg-canvas'], '#112233');
    assert.equal(runBoot(JSON.stringify({ customColors: { bgCanvas: 'url(javascript:1)' } }))['--bg-canvas'], undefined);
    assert.deepEqual(runBoot('{not json'), {});
    assert.deepEqual(runBoot(null), {});

    // 55) Sprint 9B — Pantry effectiveExpiryDate & status classification
    const { evaluatePantryItem } = require(path.join(outDir, 'inara', 'pantryEngine.js'));
    const openedSooner = evaluatePantryItem(
      {
        id: 'p1',
        name: 'Leite',
        category: 'despensa',
        location: 'geladeira',
        quantity: 2,
        unit: 'L',
        minQuantity: 1,
        expiresAt: '2027-02-01',
        openedAt: '2027-01-01',
        openShelfLifeDays: 3,
      },
      '2027-01-02'
    );
    assert.equal(openedSooner.effectiveExpiryDate, '2027-01-04');
    assert.equal(openedSooner.status, 'expiring_soon');

    const expiredItem = evaluatePantryItem(
      {
        id: 'p2',
        name: 'Iogurte',
        category: 'despensa',
        location: 'geladeira',
        quantity: 1,
        unit: 'un',
        minQuantity: 0,
        expiresAt: '2027-01-01',
        openedAt: null,
        openShelfLifeDays: null,
      },
      '2027-01-02'
    );
    assert.equal(expiredItem.status, 'expired');

    const lowStockItem = evaluatePantryItem(
      {
        id: 'p3',
        name: 'Café',
        category: 'despensa',
        location: 'armario',
        quantity: 1,
        unit: 'pct',
        minQuantity: 1,
        expiresAt: '2027-06-01',
        openedAt: null,
        openShelfLifeDays: null,
      },
      '2027-01-02'
    );
    assert.equal(lowStockItem.status, 'low_stock');

    // 56) Sprint 9B — Recipes readiness, multiplier & floor-0 deductions
    const {
      evaluateRecipeReadiness,
      computeRecipeDeductions,
    } = require(path.join(outDir, 'inara', 'recipesEngine.js'));
    const recEval = evaluateRecipeReadiness({
      recipe: { id: 'r1', title: 'Vitamina', servings: 2, prepMinutes: 5, stepsMd: '', tags: [] },
      ingredients: [
        { id: 'i1', recipeId: 'r1', pantryItemId: 'p1', ingredientName: 'Leite', quantity: 1, unit: 'L' },
      ],
      pantryItems: [openedSooner],
      todayIso: '2027-01-02',
      servingsMultiplier: 2,
    });
    assert.equal(recEval.isReady, true);
    assert.equal(recEval.usesExpiringItem, true);

    const deductions = computeRecipeDeductions({
      ingredients: [
        { id: 'i1', recipeId: 'r1', pantryItemId: 'p1', ingredientName: 'Leite', quantity: 5, unit: 'L' },
      ],
      pantryItems: [openedSooner],
      todayIso: '2027-01-02',
      servingsMultiplier: 1,
    });
    assert.equal(deductions[0].nextQuantity, 0);
    assert.equal(deductions[0].becameLowStock, true);

    // 57) Sprint 9B — Custom routine schedule & availability gate
    const { isRoutineDueForSchedule } = require(path.join(outDir, 'inara', 'telegramGuards.js'));
    // 2027-01-02 is Saturday (weekday 6)
    assert.equal(
      isRoutineDueForSchedule({
        routineKey: 'custom_lixo',
        scheduleHhmm: '14:00',
        daysOfWeekJson: '[6]',
        lastRunDate: null,
        lastRunAt: null,
        todayIso: '2027-01-02',
        nowHhmm: '14:05',
        nowMs: Date.parse('2027-01-02T17:05:00.000Z'),
        idleTimeMin: 180,
      }),
      true
    );
    assert.equal(
      isRoutineDueForSchedule({
        routineKey: 'custom_lixo',
        scheduleHhmm: '14:00',
        daysOfWeekJson: '[1,3,5]',
        lastRunDate: null,
        lastRunAt: null,
        todayIso: '2027-01-02',
        nowHhmm: '14:05',
        nowMs: Date.parse('2027-01-02T17:05:00.000Z'),
        idleTimeMin: 180,
      }),
      false
    );
    assert.equal(shouldSendProactiveToStatus('custom_lixo', 'sleeping'), false);
    assert.equal(shouldSendProactiveToStatus('custom_lixo', 'working'), false);
    assert.equal(shouldSendProactiveToStatus('custom_lixo', 'away'), false);
    assert.equal(shouldSendProactiveToStatus('custom_lixo', 'available'), true);

    // 58) Sprint 9B — Static check: no "Preparando sua rotina" flash in TodayView.tsx
    const todayViewSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'components', 'today', 'TodayView.tsx'),
      'utf8'
    );
    assert.equal(todayViewSrc.includes('Preparando sua rotina'), false);

    // 59) Sprint 9.5 — Nutrition calculator (grams & servings)
    const {
      computeNutritionForGrams,
      computeNutritionForServings,
    } = require(path.join(outDir, 'catalogs', 'nutritionCalc.js'));
    const chicken = {
      kcalPer100g: 159,
      proteinGPer100g: 32,
      carbsGPer100g: 0,
      fatGPer100g: 2.5,
      fiberGPer100g: 0,
      sodiumMgPer100g: 50,
      servingGrams: 120,
    };
    const g150 = computeNutritionForGrams(chicken, 150);
    assert.equal(g150.kcal, 239);
    assert.equal(g150.proteinG, 48);
    assert.equal(g150.fatG, 3.8);
    assert.equal(g150.sodiumMg, 75);
    const s2 = computeNutritionForServings(chicken, 2);
    assert.equal(s2.grams, 240);
    assert.equal(s2.kcal, 382);
    assert.equal(s2.proteinG, 76.8);
    assert.equal(computeNutritionForGrams(chicken, 0).kcal, 0);

    // 60) Sprint 9.5 — INCI to Avenca canonical actives mapping
    const { mapInciToAvencaActives } = require(path.join(outDir, 'catalogs', 'externalApis.js'));
    const inciSample =
      'AQUA, GLYCERIN, NIACINAMIDE, SODIUM HYALURONATE, GLYCOLIC ACID, RETINOL, PANTHENOL, CERAMIDE NP';
    const mappedActives = mapInciToAvencaActives(inciSample);
    assert.equal(mappedActives.includes('niacinamida'), true);
    assert.equal(mappedActives.includes('acido_hialuronico'), true);
    assert.equal(mappedActives.includes('acido_glicolico'), true);
    assert.equal(mappedActives.includes('retinol'), true);
    assert.equal(mappedActives.includes('pantenol'), true);
    assert.equal(mappedActives.includes('ceramidas'), true);

    // 61) Sprint 9.5 — Barcode/ISBN detection and accent-free normalization
    const {
      isBarcodeInput,
      extractIsbnDigits,
      normalizeSearchText,
    } = require(path.join(outDir, 'catalogs', 'normalize.js'));
    assert.equal(isBarcodeInput('7891000100103'), true);
    assert.equal(isBarcodeInput('78910001'), true);
    assert.equal(isBarcodeInput('frango grelhado'), false);
    assert.equal(extractIsbnDigits('978-85-359-0277-8'), '9788535902778');
    assert.equal(extractIsbnDigits('Dom Casmurro'), null);
    assert.equal(normalizeSearchText('Pão Francês + Café'), 'pao frances cafe');

    // 62) Sprint 9.5 — Seed data integrity (unique IDs, valid enums, counts)
    const {
      FOOD_SEED_TUPLES,
      SHOPPING_SEED_TUPLES,
      SKINCARE_SEED_TUPLES,
      EXERCISE_SEED_TUPLES,
    } = require(path.join(outDir, 'catalogs', 'seedData.js'));
    assert.equal(FOOD_SEED_TUPLES.length >= 120, true);
    assert.equal(SHOPPING_SEED_TUPLES.length >= 95, true);
    assert.equal(SKINCARE_SEED_TUPLES.length >= 55, true);
    assert.equal(EXERCISE_SEED_TUPLES.length >= 50, true);

    const foodIds = new Set(FOOD_SEED_TUPLES.map((t) => t[0]));
    assert.equal(foodIds.size, FOOD_SEED_TUPLES.length);
    const shopIds = new Set(SHOPPING_SEED_TUPLES.map((t) => t[0]));
    assert.equal(shopIds.size, SHOPPING_SEED_TUPLES.length);
    const validShopCats = new Set(['mercado', 'limpeza', 'hortifruti', 'pets', 'farmacia', 'casa']);
    const validLocs = new Set(['armario', 'geladeira', 'freezer', 'limpeza', 'outro']);
    for (const s of SHOPPING_SEED_TUPLES) {
      assert.equal(validShopCats.has(s[2]), true);
      assert.equal(validLocs.has(s[4]), true);
    }
    const skinIds = new Set(SKINCARE_SEED_TUPLES.map((t) => t[0]));
    assert.equal(skinIds.size, SKINCARE_SEED_TUPLES.length);
    const validZones = new Set(['face', 'body', 'face_body', 'targeted']);
    const validStyles = new Set(['dropper', 'pump', 'tube', 'jar', 'spray']);
    const validPao = new Set([3, 6, 12]);
    for (const sk of SKINCARE_SEED_TUPLES) {
      assert.equal(validZones.has(sk[4]), true);
      assert.equal(validStyles.has(sk[6]), true);
      assert.equal(sk[9] >= 1 && sk[9] <= 3, true);
      assert.equal(validPao.has(sk[11]), true);
    }
    const exIds = new Set(EXERCISE_SEED_TUPLES.map((t) => t[0]));
    assert.equal(exIds.size, EXERCISE_SEED_TUPLES.length);

    // 63) Sprint 10A — Gemini 3.5 Flash Lite defaults, 404 automatic fallback, friendly errors & AI gate
    assert.equal(DEFAULT_GEMINI_MODEL, 'gemini-3.5-flash-lite');
    assert.equal(DEFAULT_GEMINI_MODEL_LITE, 'gemini-3.5-flash-lite');
    assert.equal(FALLBACK_GEMINI_MODEL, 'gemini-3.5-flash-lite');

    const wranglerSrc = fs.readFileSync(path.join(process.cwd(), 'wrangler.jsonc'), 'utf8');
    assert.equal(wranglerSrc.includes('"GEMINI_MODEL": "gemini-3.5-flash-lite"'), true);
    assert.equal(wranglerSrc.includes('"GEMINI_MODEL_LITE": "gemini-3.5-flash-lite"'), true);

    const devVarsSrc = fs.readFileSync(path.join(process.cwd(), '.dev.vars.example'), 'utf8');
    assert.equal(devVarsSrc.includes('GEMINI_MODEL=gemini-3.5-flash-lite'), true);
    assert.equal(devVarsSrc.includes('GEMINI_MODEL_LITE=gemini-3.5-flash-lite'), true);

    const fallbackModelsTried = [];
    let fallbackLogged = null;
    const fallbackOut = await runGeminiWithModelFallback({
      requestedModel: 'gemini-2.5-flash',
      fallbackModel: 'gemini-3.5-flash-lite',
      invoke: async (model) => {
        fallbackModelsTried.push(model);
        if (model === 'gemini-2.5-flash') {
          throw new GeminiClientError(
            'GEMINI_HTTP_ERROR',
            formatFriendlyGeminiError(404, 'GEMINI_HTTP_ERROR'),
            404,
            'HTTP 404 (gemini-2.5-flash): no longer available'
          );
        }
        return { text: 'ok', model };
      },
      onFallback: async (info) => {
        fallbackLogged = info;
      },
    });
    assert.deepEqual(fallbackModelsTried, ['gemini-2.5-flash', 'gemini-3.5-flash-lite']);
    assert.equal(fallbackOut.fellBack, true);
    assert.equal(fallbackOut.usedModel, 'gemini-3.5-flash-lite');
    assert.equal(fallbackLogged?.fromModel, 'gemini-2.5-flash');
    assert.equal(fallbackLogged?.toModel, 'gemini-3.5-flash-lite');

    const friendly404 = formatFriendlyGeminiError(404, 'GEMINI_HTTP_ERROR');
    assert.equal(friendly404.includes('{'), false);
    assert.equal(friendly404.includes('}'), false);
    assert.equal(friendly404.includes('HTTP'), false);

    const gateAllowed = evaluateAiGate({
      config: {
        apiKey: 'fake-key',
        aiConfigured: true,
        aiEnabled: true,
        defaultModel: DEFAULT_GEMINI_MODEL,
        liteModel: DEFAULT_GEMINI_MODEL_LITE,
      },
      policies: { ai_master_enabled: true, ai_daily_limit_per_user: 12 },
      userAiEnabled: true,
      userDailyLimit: 0,
      usedToday: 0,
    });
    assert.equal(gateAllowed.allowed, true);
    assert.equal(gateAllowed.effectiveLimit, 12);

    // 64) Sprint 10A — Customizable Home quick shortcuts CRUD & sanitization
    const {
      parseAndSanitizeQuickShortcuts,
      addQuickShortcut,
      updateQuickShortcut,
      removeQuickShortcut,
      moveQuickShortcut,
      toEventModuleId,
      DEFAULT_HOME_QUICK_SHORTCUTS,
    } = require(path.join(outDir, 'home', 'quickShortcuts.js'));
    assert.equal(
      parseAndSanitizeQuickShortcuts(undefined).length,
      DEFAULT_HOME_QUICK_SHORTCUTS.length
    );
    assert.equal(parseAndSanitizeQuickShortcuts(null).length, DEFAULT_HOME_QUICK_SHORTCUTS.length);
    // Explicit empty list must be preserved so users can delete all defaults
    assert.deepEqual(parseAndSanitizeQuickShortcuts([]), []);
    assert.deepEqual(parseAndSanitizeQuickShortcuts('[]'), []);

    let scList = parseAndSanitizeQuickShortcuts([]);
    scList = addQuickShortcut(scList, {
      id: 'whey_1',
      kind: 'custom_habit',
      title: 'Tomei Whey',
      iconKey: 'zap',
      moduleKey: 'academia',
      points: 99,
    });
    assert.equal(scList.length, 1);
    assert.equal(scList[0].points, 5); // clamped
    scList = addQuickShortcut(scList, {
      id: 'water_1',
      kind: 'module_action',
      actionId: 'water_250',
      title: 'Água',
      iconKey: 'droplets',
      moduleKey: 'companero',
    });
    assert.equal(scList.length, 2);
    scList = moveQuickShortcut(scList, 'water_1', -1);
    assert.equal(scList[0].id, 'water_1');
    scList = updateQuickShortcut(scList, 'whey_1', { title: 'Whey pós-treino', points: 2 });
    assert.equal(scList[1].title, 'Whey pós-treino');
    assert.equal(scList[1].points, 2);
    scList = removeQuickShortcut(scList, 'water_1');
    assert.equal(scList.length, 1);
    assert.equal(toEventModuleId('calendario'), 'companero');
    assert.equal(toEventModuleId('academia'), 'academia');

    // 65) Sprint 10A — Calendar aggregation includes Inara tasks with due_date & meta
    const { aggregateCalendarItems: aggregateCal10a } = require(
      path.join(outDir, 'sprint3', 'calendar.js')
    );
    const cal10aItems = aggregateCal10a({
      monthYm: '2027-01',
      calendarEvents: [],
      inaraTasks: [
        {
          id: 't_due',
          title: 'Trocar filtro',
          area: 'cozinha',
          status: 'todo',
          boardStatus: 'in_progress',
          priority: 'high',
          dueDate: '2027-01-12',
          dueTime: '14:30',
          assignedToName: 'Alexandre',
        },
        {
          id: 't_done',
          title: 'Lavar varanda',
          area: 'externa',
          status: 'todo',
          boardStatus: 'done',
          dueDate: '2027-01-13',
        },
        {
          id: 't_nodate',
          title: 'Sem prazo',
          area: 'geral',
          status: 'todo',
          dueDate: null,
        },
      ],
      workouts: [],
      readingSessions: [],
      goals: [],
    });
    assert.equal(cal10aItems.length, 2);
    assert.equal(cal10aItems[0].taskId, 't_due');
    assert.equal(cal10aItems[0].time, '14:30');
    assert.equal(cal10aItems[0].tone, 'red');
    assert.equal(cal10aItems[0].completed, false);
    assert.equal(cal10aItems[0].subtitle, 'Inara · cozinha · Alexandre');
    assert.equal(cal10aItems[1].taskId, 't_done');
    assert.equal(cal10aItems[1].completed, true);
    assert.equal(cal10aItems[1].tone, 'green');

    // 66) Sprint 10A — Navigation history stack & schedule summary formatting
    const {
      pushHistoryPath,
      popHistoryPath,
      resolveBackTarget,
    } = require(path.join(outDir, 'navigation', 'historyStack.js'));
    let navStack = pushHistoryPath([], '/');
    navStack = pushHistoryPath(navStack, '/apps');
    navStack = pushHistoryPath(navStack, '/academia');
    assert.deepEqual(navStack, ['/', '/apps', '/academia']);
    assert.deepEqual(resolveBackTarget(navStack, '/academia', '/'), {
      useRouterBack: true,
      fallbackHref: '/',
    });
    navStack = popHistoryPath(navStack);
    assert.deepEqual(navStack, ['/', '/apps']);
    assert.deepEqual(resolveBackTarget(['/academia'], '/academia', '/apps'), {
      useRouterBack: false,
      fallbackHref: '/apps',
    });

    const { formatScheduleSummaryPt } = require(
      path.join(outDir, 'calendar', 'availabilityEngine.js')
    );
    assert.equal(
      formatScheduleSummaryPt({
        daysOfWeek: [1, 2, 3, 4, 5],
        startTime: '08:00',
        endTime: '18:00',
      }),
      'Seg a Sex · 08:00 às 18:00'
    );
    assert.equal(
      formatScheduleSummaryPt({
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        startTime: '23:00',
        endTime: '07:00',
      }),
      'Todos os dias · 23:00 às 07:00'
    );
    assert.equal(
      formatScheduleSummaryPt({
        daysOfWeek: [0, 6],
        startTime: '10:00',
        endTime: '14:00',
      }),
      'Sáb e Dom · 10:00 às 14:00'
    );

    // 67) Sprint 10A — Static audits: zero jargon in user views, /apps cleanup, AppShell decoupling, zero SCSS hex
    const userViewFiles = [
      'src/components/progress/ProgressView.tsx',
      'src/components/apps/AppsDirectoryView.tsx',
      'src/components/today/TodayView.tsx',
      'src/modules/layers/LayersTodayCard.tsx',
      'src/modules/layers/LayersView.tsx',
      'src/components/settings/SettingsGeralView.tsx',
      'src/components/settings/SettingsModulosView.tsx',
    ];
    for (const relPath of userViewFiles) {
      const content = fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
      assert.equal(content.includes('Ofensiva real (D1)'), false, `${relPath} has D1 jargon`);
      assert.equal(content.includes('Pronto p/ port'), false, `${relPath} has port jargon`);
      assert.equal(content.includes('Aguardando port'), false, `${relPath} has port jargon`);
    }

    const appsSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/apps/AppsDirectoryView.tsx'),
      'utf8'
    );
    assert.equal(appsSrc.includes('Super Calendário'), false);
    assert.equal(appsSrc.includes('Visão Morador'), false);

    const appShellSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/shell/AppShell.tsx'),
      'utf8'
    );
    assert.equal(/pathname\.startsWith\('\/(academia|avenca|inara|leitura|companero|financas|layers|metas)/.test(appShellSrc), false);

    const collectScssFiles = (dir) => {
      const results = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          results.push(...collectScssFiles(full));
        } else if (entry.name.endsWith('.scss') && full !== path.join(process.cwd(), 'src/styles/tokens.scss')) {
          results.push(full);
        }
      }
      return results;
    };
    const hexRegex = /#[0-9a-fA-F]{3,8}\b/;
    for (const scssFile of collectScssFiles(path.join(process.cwd(), 'src'))) {
      const scssContent = fs.readFileSync(scssFile, 'utf8');
      assert.equal(
        hexRegex.test(scssContent),
        false,
        `Hardcoded hex found outside tokens.scss: ${scssFile}`
      );
    }

    // 68) Sprint 10B — resolveSolarGuardian exact sunrise/sunset transitions & fallback
    const {
      resolveSolarGuardian,
      computeBottleFillRatio: computeFill10B,
    } = require(path.join(outDir, 'avenca', 'clinicalEngine.js'));
    const sunriseSample = '2027-01-02T05:54';
    const sunsetSample = '2027-01-02T18:42';
    const preSunrise = resolveSolarGuardian('2027-01-02T05:53', sunriseSample, sunsetSample);
    assert.equal(preSunrise.guardian, 'Jaci');
    assert.equal(preSunrise.shift, 'noite');
    assert.equal(preSunrise.isDaytime, false);
    assert.equal(preSunrise.nextTransitionLabel, 'Nascer do sol às 05:54');
    assert.equal(preSunrise.source, 'solar');

    const atSunrise = resolveSolarGuardian('2027-01-02T05:54', sunriseSample, sunsetSample);
    assert.equal(atSunrise.guardian, 'Araci');
    assert.equal(atSunrise.shift, 'manha');
    assert.equal(atSunrise.isDaytime, true);
    assert.equal(atSunrise.nextTransitionLabel, 'Pôr do sol às 18:42');

    const preSunset = resolveSolarGuardian('2027-01-02T18:41', sunriseSample, sunsetSample);
    assert.equal(preSunset.guardian, 'Araci');
    assert.equal(preSunset.isDaytime, true);

    const atSunset = resolveSolarGuardian('2027-01-02T18:42', sunriseSample, sunsetSample);
    assert.equal(atSunset.guardian, 'Jaci');
    assert.equal(atSunset.shift, 'noite');
    assert.equal(atSunset.isDaytime, false);
    assert.equal(atSunset.nextTransitionLabel, 'Nascer do sol às 05:54');

    const solarFallbackDay = resolveSolarGuardian('2027-01-02T10:00');
    assert.equal(solarFallbackDay.guardian, 'Araci');
    assert.equal(solarFallbackDay.source, 'fallback');
    assert.equal(solarFallbackDay.sunriseHhmm, '06:00');
    assert.equal(solarFallbackDay.sunsetHhmm, '18:00');

    const solarFallbackNight = resolveSolarGuardian('2027-01-02T20:00', null, null);
    assert.equal(solarFallbackNight.guardian, 'Jaci');
    assert.equal(solarFallbackNight.source, 'fallback');

    // 69) Sprint 10B — stick (Bastão) and other (Outros) D1 CHECK-safe bottle shapes
    const {
      AVENCA_BOTTLE_STYLES: bottleStyles10B,
      toD1BottleStyle,
      isOverrideBottleStyle,
      sanitizeBottleShapeOverrides,
      resolveEffectiveBottleStyle,
    } = require(path.join(outDir, 'sprint4', 'avenca.js'));
    assert.equal(bottleStyles10B.length, 7);
    assert.equal(bottleStyles10B.some((s) => s.key === 'stick' && s.label === 'Bastão'), true);
    assert.equal(bottleStyles10B.some((s) => s.key === 'other' && s.label === 'Outros'), true);
    assert.equal(isOverrideBottleStyle('stick'), true);
    assert.equal(isOverrideBottleStyle('other'), true);
    assert.equal(isOverrideBottleStyle('pump'), false);
    assert.equal(toD1BottleStyle('stick'), 'tube');
    assert.equal(toD1BottleStyle('other'), 'jar');
    assert.equal(toD1BottleStyle('dropper'), 'dropper');

    const overrides = sanitizeBottleShapeOverrides(
      JSON.stringify({ p1: 'stick', p2: 'other', p3: 'invalid', p4: 'pump' })
    );
    assert.deepEqual(overrides, { p1: 'stick', p2: 'other' });
    assert.equal(resolveEffectiveBottleStyle('tube', 'p1', overrides), 'stick');
    assert.equal(resolveEffectiveBottleStyle('jar', 'p2', overrides), 'other');
    assert.equal(resolveEffectiveBottleStyle('pump', 'p9', overrides), 'pump');
    assert.ok(computeFill10B('40g', 'stick', 5) > 0 && computeFill10B('40g', 'stick', 5) < 1);
    assert.ok(computeFill10B('50ml', 'other', 5) > 0 && computeFill10B('50ml', 'other', 5) < 1);

    // 70) Sprint 10B — Amigos removal, settings mirroring, reusable pickers & Product sheet audit
    const avencaSubNavKeys = HUB_MODULE_MAP.avenca.subNav.map((i) => i.key);
    assert.equal(avencaSubNavKeys.includes('amigos'), false);
    assert.equal(avencaSubNavKeys.includes('ajustes'), true);

    const readRepoFile = (rel) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
    const amigosRedirectSrc = readRepoFile('src/app/(hub)/avenca/amigos/page.tsx');
    assert.equal(amigosRedirectSrc.includes("redirect('/avenca')"), true);

    for (const rel of [
      'src/components/avenca/AddProductSheet.tsx',
      'src/components/avenca/PurchaseAdvisorSheet.tsx',
      'src/components/avenca/ActiveInfoSheet.tsx',
    ]) {
      const src = readRepoFile(rel);
      assert.equal(src.includes('ActiveIngredientPicker'), true, `${rel} missing ActiveIngredientPicker`);
      assert.equal(src.includes('ACTIVES_LIST.map'), false, `${rel} still has ACTIVES_LIST.map chip wall`);
    }

    const addSheetSrc = readRepoFile('src/components/avenca/AddProductSheet.tsx');
    assert.equal(addSheetSrc.includes('type="range"'), true);
    assert.equal(addSheetSrc.includes('Favorito (Holy Grail)'), false);
    assert.equal(addSheetSrc.includes('Compartilhado com amigos'), false);

    const bancadaSrc = readRepoFile('src/components/avenca/AvencaBancadaPanel.tsx');
    assert.equal(bancadaSrc.includes('Mostrar apenas Compartilhados'), false);
    assert.equal(bancadaSrc.includes('Holy Grail'), false);

    const playlistsSrc = readRepoFile('src/components/avenca/AvencaPlaylistsPanel.tsx');
    assert.equal(playlistsSrc.includes('ProductPicker'), true);
    assert.equal(playlistsSrc.includes('activeProducts.map((prod)'), false);

    const workspaceSrc = readRepoFile('src/components/avenca/AvencaWorkspace.tsx');
    assert.equal(workspaceSrc.includes('ProductPicker'), true);
    assert.equal(workspaceSrc.includes('AvencaSettingsPanel'), true);
    assert.equal(workspaceSrc.includes('AvencaFriendsPanel'), false);
    assert.equal(workspaceSrc.includes('Manhã · Araci'), false);
    assert.equal(workspaceSrc.includes('Noite · Jaci'), false);

    const modDetailSrc = readRepoFile('src/components/settings/ModuleSettingsDetailView.tsx');
    assert.equal(modDetailSrc.includes('AvencaSettingsPanel'), true);

    // 71) Sprint 10C — computeHouseScore (0-100%, 4 subcategories, qualitative bands)
    const {
      computeHouseScore,
      formatHouseScoreTelegramMessage,
      resolveHouseScoreBand,
    } = require(path.join(outDir, 'inara', 'houseScore.js'));

    const spotlessScore = computeHouseScore({
      todayIso: '2027-01-02',
      tasks: [{ boardStatus: 'done', dueDate: '2027-01-02' }],
      autoTaskRules: [{ isActive: true, lastGeneratedDate: '2027-01-02' }],
      shopping: [],
      totalPendingExpensesCents: 0,
      pendingExpensesCount: 0,
    });
    assert.ok(spotlessScore.score >= 90 && spotlessScore.score <= 100);
    assert.equal(spotlessScore.band, 'impecavel');
    assert.equal(spotlessScore.bandLabel, 'Impecável');
    assert.equal(spotlessScore.subcategories.length, 4);
    assert.deepEqual(
      spotlessScore.subcategories.map((s) => s.key),
      ['tasks', 'auto_tasks', 'shopping', 'finances']
    );
    const tgScoreMsg = formatHouseScoreTelegramMessage(spotlessScore);
    assert.equal(tgScoreMsg.includes('Pontuação da Casa:'), true);
    assert.equal(tgScoreMsg.includes('Rotina & Tarefas'), true);

    const messyScore = computeHouseScore({
      todayIso: '2027-01-02',
      tasks: [
        { boardStatus: 'todo', dueDate: '2026-12-28' },
        { boardStatus: 'todo', dueDate: '2026-12-29' },
        { boardStatus: 'todo', dueDate: '2026-12-30' },
        { boardStatus: 'todo', dueDate: '2026-12-31' },
      ],
      autoTaskRules: [{ isActive: true, lastGeneratedDate: null }],
      shopping: [
        { isChecked: false, urgency: 'Alta' },
        { isChecked: false, urgency: 'Alta' },
        { isChecked: false, urgency: 'Alta' },
      ],
      totalPendingExpensesCents: 200000,
      pendingExpensesCount: 8,
    });
    assert.ok(messyScore.score < 50);
    assert.equal(messyScore.band, 'acumulando');
    assert.equal(resolveHouseScoreBand(80).bandLabel, 'Em ordem');
    assert.equal(resolveHouseScoreBand(60).bandLabel, 'Atenção');

    // 72) Sprint 10C — autoTasks (idempotent weekday selection + rain weather warning)
    const {
      AUTO_TASK_TEMPLATES,
      buildAutoTaskRuleFromTemplate,
      evaluateAutoTaskWeatherWarning,
      isAutoTaskDueOnDate,
      selectDueAutoTaskRules,
    } = require(path.join(outDir, 'inara', 'autoTasksEngine.js'));

    assert.ok(AUTO_TASK_TEMPLATES.length >= 6);
    const laundryRule = buildAutoTaskRuleFromTemplate('laundry');
    assert.ok(laundryRule);
    assert.equal(laundryRule.weatherSensitive, 'avoid_rain');
    // 2027-01-02 is Saturday (weekday 6); laundry runs on [2, 6]
    assert.equal(isAutoTaskDueOnDate(laundryRule, '2027-01-02'), true);
    // 2027-01-03 is Sunday (weekday 0) -> not due
    assert.equal(isAutoTaskDueOnDate(laundryRule, '2027-01-03'), false);
    // Idempotency: once lastGeneratedDate === businessDate, it is no longer due
    const alreadyGenerated = { ...laundryRule, lastGeneratedDate: '2027-01-02' };
    assert.equal(selectDueAutoTaskRules([alreadyGenerated], '2027-01-02').length, 0);
    // Weather alert when avoid_rain and rain >= 50%
    const rainWarnHigh = evaluateAutoTaskWeatherWarning({
      weatherSensitive: 'avoid_rain',
      precipitationProbabilityPct: 65,
    });
    assert.ok(rainWarnHigh && rainWarnHigh.includes('65%'));
    const rainWarnLow = evaluateAutoTaskWeatherWarning({
      weatherSensitive: 'avoid_rain',
      precipitationProbabilityPct: 30,
    });
    assert.equal(rainWarnLow, null);

    // 73) Sprint 10C — Telegram tolerant command parser & never-silent unlinked help
    const {
      parseTelegramCommand,
      buildTelegramDeepLink,
      buildUnlinkedTelegramHelpMessage,
    } = require(path.join(outDir, 'inara', 'telegramGuards.js'));

    const cmd1 = parseTelegramCommand('/vincular@InaraBot   abc123  ');
    assert.equal(cmd1.command, '/vincular');
    assert.equal(cmd1.isLinkAttempt, true);
    assert.equal(cmd1.linkCode, 'ABC123');

    const cmd2 = parseTelegramCommand('/VINCULAR  XyZ987');
    assert.equal(cmd2.isLinkAttempt, true);
    assert.equal(cmd2.linkCode, 'XYZ987');

    const cmd3 = parseTelegramCommand('/start@InaraBot link_ab12cd');
    assert.equal(cmd3.command, '/start');
    assert.equal(cmd3.isLinkAttempt, true);
    assert.equal(cmd3.linkCode, 'AB12CD');

    const cmd4 = parseTelegramCommand('/casa@InaraBot');
    assert.equal(cmd4.command, '/casa');
    assert.equal(cmd4.isLinkAttempt, false);

    assert.equal(
      buildTelegramDeepLink('@InaraHouseBot', 'ab12cd'),
      'https://t.me/InaraHouseBot?start=link_AB12CD'
    );
    const unlinkedMsg = buildUnlinkedTelegramHelpMessage();
    assert.ok(unlinkedMsg.includes('/vincular CODIGO'));
    assert.ok(unlinkedMsg.includes('Inara → Ajustes'));

    // 74) Sprint 10C — Quick 1-line shopping parser + personal finance mirror share
    const {
      parseQuickShoppingInput,
      computePersonalMirrorShareCents,
    } = require(path.join(outDir, 'inara', 'quickShopping.js'));

    const sampleCatalog = [
      { name: 'Leite Integral', shoppingCategory: 'mercado' },
      { name: 'Detergente Neutro', shoppingCategory: 'limpeza' },
      { name: 'Ração Gatos', shoppingCategory: 'pets' },
    ];
    const quickItems = parseQuickShoppingInput('leite, detergente, banana, leite', sampleCatalog);
    assert.equal(quickItems.length, 3);
    assert.equal(quickItems[0].category, 'mercado');
    assert.equal(quickItems[1].category, 'limpeza');
    assert.equal(quickItems[2].category, 'hortifruti');

    assert.equal(
      computePersonalMirrorShareCents({
        amountCents: 10000,
        expenseType: 'collective',
        householdMemberCount: 2,
        paidByUserId: 'u1',
        currentUserId: 'u1',
      }),
      5000
    );
    assert.equal(
      computePersonalMirrorShareCents({
        amountCents: 8000,
        expenseType: 'individual',
        householdMemberCount: 2,
        paidByUserId: 'u1',
        beneficiaryUserId: 'u2',
        currentUserId: 'u1',
      }),
      0
    );

    // 75) Sprint 10C — Updated Inara registry sub-routes, redirects, and mirrored settings
    const inaraSubNav = HUB_MODULE_MAP.inara.subNav;
    const inaraKeys = inaraSubNav.map((i) => i.key);
    const inaraPrimaryKeys = inaraSubNav.filter((i) => i.primary).map((i) => i.key);
    assert.deepEqual(inaraPrimaryKeys, ['inicio', 'tarefas', 'compras', 'financas']);
    assert.equal(inaraKeys.includes('mural'), false);
    assert.equal(inaraKeys.includes('acerto'), false);
    assert.equal(inaraKeys.includes('config'), false);
    assert.equal(inaraKeys.includes('jornal'), true);
    assert.equal(inaraKeys.includes('financas'), true);
    assert.equal(inaraKeys.includes('ajustes'), true);

    assert.equal(
      readRepoFile('src/app/(hub)/inara/mural/page.tsx').includes("redirect('/inara/jornal')"),
      true
    );
    assert.equal(
      readRepoFile('src/app/(hub)/inara/acerto/page.tsx').includes("redirect('/inara/financas')"),
      true
    );
    assert.equal(
      readRepoFile('src/app/(hub)/inara/config/page.tsx').includes("redirect('/inara/ajustes')"),
      true
    );
    assert.equal(modDetailSrc.includes('InaraSettingsPanel'), true);

    const inaraWsSrc = readRepoFile('src/components/inara/InaraWorkspace.tsx');
    assert.equal(inaraWsSrc.includes('Hall of Fame'), false);
    assert.equal(inaraWsSrc.includes('Pontuação da Casa'), true);

    console.log('CORE_TESTS_PASSED (75 suites)');
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
