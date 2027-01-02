import { createId } from '../id';

export const AUTO_TASK_RULES_SETTING_KEY = 'inara.auto_task_rules_json';
export const HOUSE_WEATHER_CITY_SETTING_KEY = 'inara.weather_city';
export const TELEGRAM_BOT_META_SETTING_KEY = 'inara.telegram_bot_meta_json';
export const DEFAULT_HOUSE_WEATHER_CITY = 'Araguari';

export type AutoTaskWeatherSensitivity = 'none' | 'avoid_rain' | 'rain_alert';

export interface InaraAutoTaskRule {
  id: string;
  title: string;
  area: string;
  daysOfWeek: number[]; // 0 = Dom .. 6 = Sab
  dueTime: string | null; // HH:MM
  priority: 'low' | 'normal' | 'high';
  weatherSensitive: AutoTaskWeatherSensitivity;
  isActive: boolean;
  lastGeneratedDate: string | null;
}

export interface AutoTaskTemplate {
  templateKey: string;
  title: string;
  area: string;
  daysOfWeek: number[];
  dueTime: string | null;
  priority: 'low' | 'normal' | 'high';
  weatherSensitive: AutoTaskWeatherSensitivity;
}

export const AUTO_TASK_TEMPLATES: readonly AutoTaskTemplate[] = [
  {
    templateKey: 'trash',
    title: 'Colocar lixo para fora',
    area: 'geral',
    daysOfWeek: [1, 3, 5],
    dueTime: '19:00',
    priority: 'high',
    weatherSensitive: 'none',
  },
  {
    templateKey: 'laundry',
    title: 'Lavar roupas',
    area: 'lavanderia',
    daysOfWeek: [2, 6],
    dueTime: '10:00',
    priority: 'normal',
    weatherSensitive: 'avoid_rain',
  },
  {
    templateKey: 'pets',
    title: 'Trocar água/areia dos pets',
    area: 'pets',
    daysOfWeek: [0, 2, 4, 6],
    dueTime: '09:00',
    priority: 'high',
    weatherSensitive: 'none',
  },
  {
    templateKey: 'fridge',
    title: 'Limpar geladeira',
    area: 'cozinha',
    daysOfWeek: [0],
    dueTime: '15:00',
    priority: 'normal',
    weatherSensitive: 'none',
  },
  {
    templateKey: 'plants',
    title: 'Regar plantas da casa',
    area: 'area_externa',
    daysOfWeek: [1, 4],
    dueTime: '08:30',
    priority: 'low',
    weatherSensitive: 'rain_alert',
  },
  {
    templateKey: 'bedding',
    title: 'Trocar roupa de cama',
    area: 'quarto',
    daysOfWeek: [6],
    dueTime: '11:00',
    priority: 'normal',
    weatherSensitive: 'avoid_rain',
  },
];

export function sanitizeAutoTaskRule(raw: unknown): InaraAutoTaskRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
  if (!title) return null;

  const id =
    typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : createId('iat');
  const area =
    typeof obj.area === 'string' && obj.area.trim() ? obj.area.trim().slice(0, 40) : 'geral';
  const rawDays = Array.isArray(obj.daysOfWeek) ? obj.daysOfWeek : [1, 3, 5];
  const daysOfWeek = Array.from(
    new Set(
      rawDays
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    )
  ).sort((a, b) => a - b);

  const dueTimeRaw = typeof obj.dueTime === 'string' ? obj.dueTime.trim() : '';
  const dueTime = /^\d{2}:\d{2}$/.test(dueTimeRaw) ? dueTimeRaw : null;

  const priority =
    obj.priority === 'high' || obj.priority === 'low' ? obj.priority : 'normal';
  const weatherSensitive: AutoTaskWeatherSensitivity =
    obj.weatherSensitive === 'avoid_rain' || obj.weatherSensitive === 'rain_alert'
      ? obj.weatherSensitive
      : 'none';
  const isActive = obj.isActive !== false;
  const lastGeneratedDate =
    typeof obj.lastGeneratedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.lastGeneratedDate)
      ? obj.lastGeneratedDate
      : null;

  return {
    id,
    title,
    area,
    daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [1],
    dueTime,
    priority,
    weatherSensitive,
    isActive,
    lastGeneratedDate,
  };
}

export function parseAutoTaskRulesJson(rawJson: string | null | undefined): InaraAutoTaskRule[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const list: InaraAutoTaskRule[] = [];
    for (const item of parsed) {
      const clean = sanitizeAutoTaskRule(item);
      if (clean) list.push(clean);
    }
    return list;
  } catch {
    return [];
  }
}

export function buildAutoTaskRuleFromTemplate(templateKey: string): InaraAutoTaskRule | null {
  const tpl = AUTO_TASK_TEMPLATES.find((t) => t.templateKey === templateKey);
  if (!tpl) return null;
  return {
    id: createId('iat'),
    title: tpl.title,
    area: tpl.area,
    daysOfWeek: [...tpl.daysOfWeek],
    dueTime: tpl.dueTime,
    priority: tpl.priority,
    weatherSensitive: tpl.weatherSensitive,
    isActive: true,
    lastGeneratedDate: null,
  };
}

export function getWeekdayForIsoDate(dateIso: string): number {
  return new Date(`${dateIso}T12:00:00.000Z`).getUTCDay();
}

export function isAutoTaskDueOnDate(rule: InaraAutoTaskRule, businessDate: string): boolean {
  if (!rule.isActive) return false;
  if (rule.lastGeneratedDate === businessDate) return false;
  const weekday = getWeekdayForIsoDate(businessDate);
  return rule.daysOfWeek.includes(weekday);
}

export function evaluateAutoTaskWeatherWarning(input: {
  weatherSensitive: AutoTaskWeatherSensitivity;
  precipitationProbabilityPct: number;
}): string | null {
  const rainPct = Math.max(0, Math.min(100, Math.round(input.precipitationProbabilityPct || 0)));
  if (input.weatherSensitive === 'avoid_rain' && rainPct >= 50) {
    return `Alta chance de chuva hoje (${rainPct}%) — vale considerar adiar ou secar em local coberto.`;
  }
  if (input.weatherSensitive === 'rain_alert' && rainPct >= 60) {
    return `Previsão de chuva hoje (${rainPct}%) — talvez a chuva já ajude nessa tarefa.`;
  }
  return null;
}

export function selectDueAutoTaskRules(
  rules: readonly InaraAutoTaskRule[],
  businessDate: string
): InaraAutoTaskRule[] {
  return rules.filter((r) => isAutoTaskDueOnDate(r, businessDate));
}
