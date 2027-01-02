import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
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

  return NextResponse.json({ ok: true, weather });
}
