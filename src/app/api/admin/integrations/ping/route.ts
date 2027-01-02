import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { getCatalogCounts } from '@/core/catalogs/catalogService';
import { pingExternalIntegration } from '@/core/catalogs/externalApis';
import { getWorkerEnv } from '@/core/db/d1';

export const dynamic = 'force-dynamic';

function isConfigured(val: unknown): boolean {
  return typeof val === 'string' && val.trim().length > 0;
}

export async function GET(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const env = await getWorkerEnv();
  const counts = await getCatalogCounts(auth.db);

  return NextResponse.json({
    ok: true,
    secrets: {
      GEMINI_API_KEY: isConfigured(env.GEMINI_API_KEY ?? process.env.GEMINI_API_KEY),
      TELEGRAM_BOT_TOKEN: isConfigured(env.TELEGRAM_BOT_TOKEN ?? process.env.TELEGRAM_BOT_TOKEN),
      TELEGRAM_WEBHOOK_SECRET: isConfigured(
        env.TELEGRAM_WEBHOOK_SECRET ?? process.env.TELEGRAM_WEBHOOK_SECRET
      ),
      AUTH_SESSION_SECRET: isConfigured(env.AUTH_SESSION_SECRET ?? process.env.AUTH_SESSION_SECRET),
    },
    counts,
  });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const [openMeteo, openFoodFacts, openBeautyFacts, openLibrary] = await Promise.all([
    pingExternalIntegration('open_meteo'),
    pingExternalIntegration('open_food_facts'),
    pingExternalIntegration('open_beauty_facts'),
    pingExternalIntegration('open_library'),
  ]);

  return NextResponse.json({
    ok: true,
    pings: {
      open_meteo: openMeteo,
      open_food_facts: openFoodFacts,
      open_beauty_facts: openBeautyFacts,
      open_library: openLibrary,
    },
  });
}
