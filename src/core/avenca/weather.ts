import type { TravelScenario } from './types';

export interface AvencaWeatherSnapshot {
  city: string;
  temperatureC: number;
  humidityPct: number;
  uvIndex: number;
  source: 'open-meteo' | 'fallback';
  advice: string;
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

export async function fetchWeatherForCity(input: {
  city: string;
  travelMode?: boolean;
  travelScenario?: TravelScenario;
}): Promise<AvencaWeatherSnapshot> {
  const scenario = input.travelScenario ?? 'coastal_uv';
  const fallbackData = SCENARIO_FALLBACKS[scenario];
  const city = input.city.trim();

  if (!city) {
    return {
      city: fallbackData.label,
      temperatureC: fallbackData.temperatureC,
      humidityPct: fallbackData.humidityPct,
      uvIndex: fallbackData.uvIndex,
      source: 'fallback',
      advice: buildWeatherSkincareAdvice({
        ...fallbackData,
        travelMode: input.travelMode,
        travelScenario: scenario,
      }),
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);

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

    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,relative_humidity_2m,uv_index&timezone=America%2FSao_Paulo`;
    const wRes = await fetch(weatherUrl, { signal: controller.signal });
    if (!wRes.ok) throw new Error('weather');
    const wJson = (await wRes.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        uv_index?: number;
      };
    };

    const temperatureC = Number(wJson.current?.temperature_2m ?? fallbackData.temperatureC);
    const humidityPct = Number(wJson.current?.relative_humidity_2m ?? fallbackData.humidityPct);
    const uvIndex = Number(wJson.current?.uv_index ?? fallbackData.uvIndex);

    return {
      city: hit.name || city,
      temperatureC: Math.round(temperatureC),
      humidityPct: Math.round(humidityPct),
      uvIndex: Math.round(uvIndex * 10) / 10,
      source: 'open-meteo',
      advice: buildWeatherSkincareAdvice({
        temperatureC,
        humidityPct,
        uvIndex,
        travelMode: input.travelMode,
        travelScenario: scenario,
      }),
    };
  } catch {
    return {
      city,
      temperatureC: fallbackData.temperatureC,
      humidityPct: fallbackData.humidityPct,
      uvIndex: fallbackData.uvIndex,
      source: 'fallback',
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
