import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-core-test-'));

try {
  execSync(
    `npx tsc src/core/types.ts src/core/time.ts src/core/streak.ts src/core/ai/config.ts --outDir "${outDir}" --module commonjs --target ES2022 --moduleResolution node --esModuleInterop --strict --skipLibCheck`,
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

  // 3) Shield earned every 5 consecutive qualified days & consumed automatically on missed closed day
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
  assert.equal(after5.todayStatus, 'in_progress');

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
  assert.equal(afterReset.shields, 0);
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
  const after15 = evaluateStreak({
    events: events15,
    settings,
    logicalToday: '2026-05-16',
    closedDates: closed15,
    seedStartDate: start,
  });
  assert.equal(after15.currentStreak, 15);
  assert.equal(after15.shields, 2);

  // 5) Dormant Gemini client configuration & safety lock
  const emptyCfg = resolveAiConfigFromEnv({});
  assert.equal(emptyCfg.defaultModel, DEFAULT_GEMINI_MODEL);
  assert.equal(emptyCfg.liteModel, DEFAULT_GEMINI_MODEL_LITE);
  assert.equal(emptyCfg.aiConfigured, false);
  assert.equal(emptyCfg.aiEnabled, false);
  assert.throws(() => assertAiCallable(emptyCfg), { code: 'AI_DISABLED' });

  const disabledWithKey = resolveAiConfigFromEnv({
    GEMINI_API_KEY: 'dummy-test-key-value',
    AI_FEATURES_ENABLED: 'false',
  });
  assert.equal(disabledWithKey.aiConfigured, true);
  assert.equal(disabledWithKey.aiEnabled, false);
  assert.throws(() => assertAiCallable(disabledWithKey), { code: 'AI_DISABLED' });

  const enabledWithoutKey = resolveAiConfigFromEnv({
    AI_FEATURES_ENABLED: 'true',
  });
  assert.equal(enabledWithoutKey.aiConfigured, false);
  assert.equal(enabledWithoutKey.aiEnabled, true);
  assert.throws(() => assertAiCallable(enabledWithoutKey), { code: 'AI_NOT_CONFIGURED' });

  const publicStatus = toPublicAiStatus(disabledWithKey);
  assert.deepEqual(Object.keys(publicStatus).sort(), [
    'aiConfigured',
    'aiEnabled',
    'defaultModel',
    'liteModel',
    'ok',
  ]);
  assert.equal(JSON.stringify(publicStatus).includes('dummy-test-key-value'), false);

  console.log('CORE_TESTS_PASSED (5 suites)');
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
