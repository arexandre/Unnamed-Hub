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
      `npx tsc src/core/types.ts src/core/time.ts src/core/streak.ts src/core/ai/config.ts src/core/auth/types.ts src/core/auth/secrets.ts src/core/auth/session.ts src/core/timeWindows.ts src/core/cron/schedule.ts src/core/settings/catalog.ts src/core/settings/cascade.ts --outDir "${outDir}" --module commonjs --target ES2022 --moduleResolution node --esModuleInterop --strict --skipLibCheck`,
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
      DEFAULT_GEMINI_MODEL,
      DEFAULT_GEMINI_MODEL_LITE,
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

    console.log('CORE_TESTS_PASSED (11 suites)');
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
