import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { resolveSolarGuardian } from '@/core/avenca/clinicalEngine';
import { ensureAvencaProfile } from '@/core/avenca/d1Store';
import { fetchWeatherForCity } from '@/core/avenca/weather';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const overrideCity = url.searchParams.get('city');
  const profile = await ensureAvencaProfile(auth.db, auth.user.id);
  const city = overrideCity !== null ? overrideCity : profile.city;

  const weather = await fetchWeatherForCity({
    city,
    travelMode: profile.travelMode,
    travelScenario: profile.travelScenario,
  });
  const solar = resolveSolarGuardian(new Date(), weather.sunriseIso, weather.sunsetIso);

  return NextResponse.json({
    ok: true,
    weather,
    solar: {
      guardian: solar.guardian,
      shift: solar.shift,
      isDaytime: solar.isDaytime,
      sunriseHhmm: solar.sunriseHhmm,
      sunsetHhmm: solar.sunsetHhmm,
      nextTransitionType: solar.nextTransitionType,
      nextTransitionHhmm: solar.nextTransitionHhmm,
      nextTransitionLabel: solar.nextTransitionLabel,
      source: solar.source,
      city: weather.city,
    },
  });
}
