import { createId } from '../id';
import type { D1Database } from '../db/d1';
import { createInaraTaskV2, getActiveHouseholdResidents, pickFairAssigneeForTask } from './inaraRepo';
import {
  AUTO_TASK_RULES_SETTING_KEY,
  AUTO_TASK_TEMPLATES,
  buildAutoTaskRuleFromTemplate,
  DEFAULT_HOUSE_WEATHER_CITY,
  evaluateAutoTaskWeatherWarning,
  getWeekdayForIsoDate,
  HOUSE_WEATHER_CITY_SETTING_KEY,
  isAutoTaskDueOnDate,
  parseAutoTaskRulesJson,
  sanitizeAutoTaskRule,
  selectDueAutoTaskRules,
  TELEGRAM_BOT_META_SETTING_KEY,
  type AutoTaskTemplate,
  type AutoTaskWeatherSensitivity,
  type InaraAutoTaskRule,
} from './autoTasksEngine';

export {
  AUTO_TASK_RULES_SETTING_KEY,
  AUTO_TASK_TEMPLATES,
  buildAutoTaskRuleFromTemplate,
  DEFAULT_HOUSE_WEATHER_CITY,
  evaluateAutoTaskWeatherWarning,
  getWeekdayForIsoDate,
  HOUSE_WEATHER_CITY_SETTING_KEY,
  isAutoTaskDueOnDate,
  parseAutoTaskRulesJson,
  sanitizeAutoTaskRule,
  selectDueAutoTaskRules,
  TELEGRAM_BOT_META_SETTING_KEY,
  type AutoTaskTemplate,
  type AutoTaskWeatherSensitivity,
  type InaraAutoTaskRule,
};

async function readAdminGlobalSetting(db: D1Database, key: string): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT value_json
         FROM settings_entries
        WHERE layer = 'admin_global'
          AND scope_id = 'global'
          AND setting_key = ?
        LIMIT 1`
    )
    .bind(key)
    .first<{ value_json: string }>()
    .catch(() => null);
  return row?.value_json ?? null;
}

async function writeAdminGlobalSetting(
  db: D1Database,
  key: string,
  valueJson: string,
  updatedBy: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO settings_entries (id, layer, scope_id, setting_key, value_json, updated_by, updated_at)
       VALUES (?, 'admin_global', 'global', ?, ?, ?, ?)
       ON CONFLICT(layer, scope_id, setting_key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    )
    .bind(createId('set'), key, valueJson, updatedBy, nowIso)
    .run();
}

export async function loadAutoTaskRules(db: D1Database): Promise<InaraAutoTaskRule[]> {
  const raw = await readAdminGlobalSetting(db, AUTO_TASK_RULES_SETTING_KEY);
  return parseAutoTaskRulesJson(raw);
}

export async function saveAutoTaskRules(
  db: D1Database,
  rules: InaraAutoTaskRule[],
  updatedBy: string
): Promise<InaraAutoTaskRule[]> {
  const sanitized = rules
    .map((r) => sanitizeAutoTaskRule(r))
    .filter((r): r is InaraAutoTaskRule => Boolean(r));
  await writeAdminGlobalSetting(
    db,
    AUTO_TASK_RULES_SETTING_KEY,
    JSON.stringify(sanitized),
    updatedBy
  );
  return sanitized;
}

export async function loadHouseWeatherCity(db: D1Database): Promise<string> {
  const raw = await readAdminGlobalSetting(db, HOUSE_WEATHER_CITY_SETTING_KEY);
  if (!raw) return DEFAULT_HOUSE_WEATHER_CITY;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'string' && parsed.trim()) return parsed.trim();
  } catch {
    if (raw.trim()) return raw.trim();
  }
  return DEFAULT_HOUSE_WEATHER_CITY;
}

export async function saveHouseWeatherCity(
  db: D1Database,
  city: string,
  updatedBy: string
): Promise<string> {
  const clean = city.trim().slice(0, 80) || DEFAULT_HOUSE_WEATHER_CITY;
  await writeAdminGlobalSetting(
    db,
    HOUSE_WEATHER_CITY_SETTING_KEY,
    JSON.stringify(clean),
    updatedBy
  );
  return clean;
}

export interface CachedTelegramBotMeta {
  username: string;
  firstName: string;
  updatedAt: string;
}

export async function loadCachedTelegramBotMeta(
  db: D1Database
): Promise<CachedTelegramBotMeta | null> {
  const raw = await readAdminGlobalSetting(db, TELEGRAM_BOT_META_SETTING_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CachedTelegramBotMeta>;
    if (typeof parsed.username === 'string' && parsed.username.trim()) {
      return {
        username: parsed.username.trim(),
        firstName: typeof parsed.firstName === 'string' ? parsed.firstName.trim() : 'Inara',
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function saveCachedTelegramBotMeta(
  db: D1Database,
  meta: { username: string; firstName: string },
  updatedBy = 'system'
): Promise<void> {
  if (!meta.username.trim()) return;
  await writeAdminGlobalSetting(
    db,
    TELEGRAM_BOT_META_SETTING_KEY,
    JSON.stringify({
      username: meta.username.trim(),
      firstName: meta.firstName.trim(),
      updatedAt: new Date().toISOString(),
    }),
    updatedBy
  );
}

/**
 * Idempotently materializes due auto-task rules for `businessDate` into `inara_tasks` + `inara_task_meta`.
 * Safe to invoke from Cron and lazily on `/inara` or `/inara/tarefas` load.
 */
export async function materializeDueAutoTasks(
  db: D1Database,
  businessDate: string,
  options?: { actorUserId?: string; rainProbabilityPct?: number }
): Promise<{ createdCount: number; createdTitles: string[] }> {
  const rules = await loadAutoTaskRules(db);
  const dueRules = selectDueAutoTaskRules(rules, businessDate);
  if (dueRules.length === 0) {
    return { createdCount: 0, createdTitles: [] };
  }

  const residents = await getActiveHouseholdResidents(db);
  const fallbackActor = options?.actorUserId || residents[0]?.id || 'system';
  const createdTitles: string[] = [];
  const updatedIds = new Set<string>();

  for (const rule of dueRules) {
    const marker = `[auto:${rule.id}:${businessDate}]`;
    const existing = await db
      .prepare(
        `SELECT id FROM inara_tasks
          WHERE deleted_at IS NULL
            AND description LIKE ?
          LIMIT 1`
      )
      .bind(`%${marker}%`)
      .first<{ id: string }>()
      .catch(() => null);

    if (existing) {
      updatedIds.add(rule.id);
      continue;
    }

    const picked = await pickFairAssigneeForTask(db, rule.title);
    const weatherWarning =
      typeof options?.rainProbabilityPct === 'number'
        ? evaluateAutoTaskWeatherWarning({
            weatherSensitive: rule.weatherSensitive,
            precipitationProbabilityPct: options.rainProbabilityPct,
          })
        : null;

    const description = weatherWarning
      ? `${weatherWarning}\n${marker}`
      : `Tarefa automática da casa ${marker}`;

    await createInaraTaskV2(db, fallbackActor, {
      title: rule.title,
      description,
      area: rule.area,
      boardStatus: 'todo',
      priority: rule.priority,
      weight: rule.priority === 'high' ? 3 : rule.priority === 'low' ? 1 : 2,
      dueDate: businessDate,
      dueTime: rule.dueTime,
      assignedToUserId: picked?.userId ?? residents[0]?.id ?? null,
    });

    createdTitles.push(rule.title);
    updatedIds.add(rule.id);
  }

  if (updatedIds.size > 0) {
    const nextRules = rules.map((r) =>
      updatedIds.has(r.id) ? { ...r, lastGeneratedDate: businessDate } : r
    );
    await saveAutoTaskRules(db, nextRules, fallbackActor);
  }

  return { createdCount: createdTitles.length, createdTitles };
}
