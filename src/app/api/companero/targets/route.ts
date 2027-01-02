import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { DEFAULT_NUTRITION_TARGETS } from '@/core/sprint2/companero';

export const dynamic = 'force-dynamic';

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export async function PUT(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'companero' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const dailyKcalBase = clampInt(
    body.dailyKcalBase,
    DEFAULT_NUTRITION_TARGETS.dailyKcalBase,
    800,
    10000
  );
  const bonusKcalReserve = clampInt(
    body.bonusKcalReserve,
    DEFAULT_NUTRITION_TARGETS.bonusKcalReserve,
    0,
    3000
  );
  const proteinGTarget = clampInt(
    body.proteinGTarget,
    DEFAULT_NUTRITION_TARGETS.proteinGTarget,
    20,
    500
  );
  const waterMlTarget = clampInt(
    body.waterMlTarget,
    DEFAULT_NUTRITION_TARGETS.waterMlTarget,
    500,
    10000
  );
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO nutrition_targets
         (user_id, daily_kcal_base, bonus_kcal_reserve, protein_g_target, water_ml_target, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         daily_kcal_base = excluded.daily_kcal_base,
         bonus_kcal_reserve = excluded.bonus_kcal_reserve,
         protein_g_target = excluded.protein_g_target,
         water_ml_target = excluded.water_ml_target,
         updated_at = excluded.updated_at`
    )
    .bind(user.id, dailyKcalBase, bonusKcalReserve, proteinGTarget, waterMlTarget, nowIso)
    .run();

  return NextResponse.json({
    ok: true,
    targets: {
      dailyKcalBase,
      bonusKcalReserve,
      proteinGTarget,
      waterMlTarget,
    },
  });
}
