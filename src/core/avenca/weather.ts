import type { TravelScenario } from './types';

export interface AvencaWeatherSnapshot {
  city: string;
  temperatureC: number;
  temperatureMinC?: number;
  temperatureMaxC?: number;
  precipitationProbabilityPct?: number;
  weatherCode?: number;
  conditionLabel?: string;
  humidityPct: number;
  uvIndex: number;
  sunriseIso: string;
  sunsetIso: string;
  source: 'open-meteo' | 'fallback';
  solarSource: 'open-meteo' | 'fallback';
  advice: string;
}

export function describeWmoWeatherCode(code: number | null | undefined): string {
  if (typeof code !== 'number' || !Number.isFinite(code)) return 'Tempo estável';
  if (code === 0) return 'Céu limpo';
  if (code <= 2) return 'Parcialmente nublado';
  if (code === 3) return 'Nublado';
  if (code === 45 || code === 48) return 'Neblina';
  if (code >= 51 && code <= 57) return 'Garoa';
  if (code >= 61 && code <= 67) return 'Chuva';
  if (code >= 71 && code <= 77) return 'Neve';
  if (code >= 80 && code <= 82) return 'Pancadas de chuva';
  if (code >= 95) return 'Tempestade';
  return 'Tempo variável';
}

const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;
const weatherCache = new Map<
  string,
  { fetchedAt: number; dateSp: string; snapshot: AvencaWeatherSnapshot }
>();

export function getSaoPauloDateString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2027';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function buildFallbackSolarIso(dateSp: string = getSaoPauloDateString()): {
  sunriseIso: string;
  sunsetIso: string;
} {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateSp) ? dateSp : getSaoPauloDateString();
  return {
    sunriseIso: `${cleanDate}T06:00`,
    sunsetIso: `${cleanDate}T18:00`,
  };
}

const SCENARIO_FALLBACKS: Record<
  TravelScenario,
  { temperatureC: number; humidityPct: number; uvIndex: number; label: string }
> = {
  coastal_uv: {
    temperatureC: 28,
    humidityPct: 72,
    uvIndex: 8,
    label: 'Litoral / UV Alto',
  },
  mountain_cold: {
    temperatureC: 14,
    humidityPct: 48,
    uvIndex: 4,
    label: 'Serra / Frio',
  },
  arid_ac: {
    temperatureC: 23,
    humidityPct: 28,
    uvIndex: 5,
    label: 'Ar Seco / Ar-condicionado',
  },
};

export function buildWeatherSkincareAdvice(input: {
  temperatureC: number;
  humidityPct: number;
  uvIndex: number;
  travelMode?: boolean;
  travelScenario?: TravelScenario;
}): string {
  const parts: string[] = [];

  if (input.uvIndex >= 6) {
    parts.push(`UV ${input.uvIndex.toFixed(0)} elevado: reforce o FPS a cada 2–3h com Araci.`);
  } else {
    parts.push(`UV ${input.uvIndex.toFixed(0)} moderado: mantenha o FPS matinal sem pular.`);
  }

  if (input.humidityPct <= 38) {
    parts.push(
      `Umidade baixa (${input.humidityPct}%): sele Ácido Hialurônico com creme de Ceramidas para frear perda de água.`
    );
  } else if (input.humidityPct >= 75) {
    parts.push(
      `Umidade alta (${input.humidityPct}%): prefira séruns em aquagel e FPS fluido para não pesar na Zona T.`
    );
  } else {
    parts.push(`Umidade confortável (${input.humidityPct}%): cadência padrão equilibrada.`);
  }

  if (input.travelMode && input.travelScenario) {
    parts.push(`Modo Viagem (${SCENARIO_FALLBACKS[input.travelScenario].label}) ativo.`);
  }

  return parts.join(' ');
}

function isValidSolarIsoString(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value.trim());
}

export async function fetchWeatherForCity(input: {
  city: string;
  travelMode?: boolean;
  travelScenario?: TravelScenario;
}): Promise<AvencaWeatherSnapshot> {
  const scenario = input.travelScenario ?? 'coastal_uv';
  const fallbackData = SCENARIO_FALLBACKS[scenario];
  const city = input.city.trim();
  const dateSp = getSaoPauloDateString();
  const fallbackSolar = buildFallbackSolarIso(dateSp);

  if (!city) {
    return {
      city: fallbackData.label,
      temperatureC: fallbackData.temperatureC,
      temperatureMinC: fallbackData.temperatureC - 4,
      temperatureMaxC: fallbackData.temperatureC + 3,
      precipitationProbabilityPct: 15,
      weatherCode: 1,
      conditionLabel: 'Parcialmente nublado',
      humidityPct: fallbackData.humidityPct,
      uvIndex: fallbackData.uvIndex,
      sunriseIso: fallbackSolar.sunriseIso,
      sunsetIso: fallbackSolar.sunsetIso,
      source: 'fallback',
      solarSource: 'fallback',
      advice: buildWeatherSkincareAdvice({
        ...fallbackData,
        travelMode: input.travelMode,
        travelScenario: scenario,
      }),
    };
  }

  const cacheKey = `${city.toLowerCase()}|${input.travelMode ? 1 : 0}|${scenario}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.dateSp === dateSp && Date.now() - cached.fetchedAt < WEATHER_CACHE_TTL_MS) {
    return cached.snapshot;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);

  try {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      city
    )}&count=1&language=pt&format=json`;
    const geoRes = await fetch(geoUrl, { signal: controller.signal });
    if (!geoRes.ok) throw new Error('geo');
    const geoJson = (await geoRes.json()) as {
      results?: Array<{ latitude: number; longitude: number; name: string }>;
    };
    const hit = geoJson.results?.[0];
    if (!hit) throw new Error('no_city');

    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,relative_humidity_2m,uv_index,weather_code&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=America%2FSao_Paulo`;
    const wRes = await fetch(weatherUrl, { signal: controller.signal });
    if (!wRes.ok) throw new Error('weather');
    const wJson = (await wRes.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        uv_index?: number;
        weather_code?: number;
      };
      daily?: {
        sunrise?: string[];
        sunset?: string[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
      };
    };

    const temperatureC = Number(wJson.current?.temperature_2m ?? fallbackData.temperatureC);
    const humidityPct = Number(wJson.current?.relative_humidity_2m ?? fallbackData.humidityPct);
    const uvIndex = Number(wJson.current?.uv_index ?? fallbackData.uvIndex);
    const weatherCode =
      typeof wJson.current?.weather_code === 'number' ? wJson.current.weather_code : 1;
    const temperatureMinC = Number(wJson.daily?.temperature_2m_min?.[0] ?? temperatureC - 4);
    const temperatureMaxC = Number(wJson.daily?.temperature_2m_max?.[0] ?? temperatureC + 3);
    const precipitationProbabilityPct = Math.max(
      0,
      Math.min(100, Math.round(Number(wJson.daily?.precipitation_probability_max?.[0] ?? 0)))
    );

    const rawSunrise = wJson.daily?.sunrise?.[0];
    const rawSunset = wJson.daily?.sunset?.[0];
    const hasSolar = isValidSolarIsoString(rawSunrise) && isValidSolarIsoString(rawSunset);

    const snapshot: AvencaWeatherSnapshot = {
      city: hit.name || city,
      temperatureC: Math.round(temperatureC),
      temperatureMinC: Math.round(temperatureMinC),
      temperatureMaxC: Math.round(temperatureMaxC),
      precipitationProbabilityPct,
      weatherCode,
      conditionLabel: describeWmoWeatherCode(weatherCode),
      humidityPct: Math.round(humidityPct),
      uvIndex: Math.round(uvIndex * 10) / 10,
      sunriseIso: hasSolar ? rawSunrise.trim().slice(0, 16) : fallbackSolar.sunriseIso,
      sunsetIso: hasSolar ? rawSunset.trim().slice(0, 16) : fallbackSolar.sunsetIso,
      source: 'open-meteo',
      solarSource: hasSolar ? 'open-meteo' : 'fallback',
      advice: buildWeatherSkincareAdvice({
        temperatureC,
        humidityPct,
        uvIndex,
        travelMode: input.travelMode,
        travelScenario: scenario,
      }),
    };

    weatherCache.set(cacheKey, { fetchedAt: Date.now(), dateSp, snapshot });
    return snapshot;
  } catch {
    return {
      city,
      temperatureC: fallbackData.temperatureC,
      temperatureMinC: fallbackData.temperatureC - 4,
      temperatureMaxC: fallbackData.temperatureC + 3,
      precipitationProbabilityPct: 15,
      weatherCode: 1,
      conditionLabel: 'Parcialmente nublado',
      humidityPct: fallbackData.humidityPct,
      uvIndex: fallbackData.uvIndex,
      sunriseIso: fallbackSolar.sunriseIso,
      sunsetIso: fallbackSolar.sunsetIso,
      source: 'fallback',
      solarSource: 'fallback',
      advice: buildWeatherSkincareAdvice({
        ...fallbackData,
        travelMode: input.travelMode,
        travelScenario: scenario,
      }),
    };
  } finally {
    clearTimeout(timeout);
  }
}
