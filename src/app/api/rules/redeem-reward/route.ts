import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { loadUserRules } from '@/core/db/rulesService';
import { evaluateBonusProgress } from '@/core/rules/moduleRules';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { streakRules } = await loadUserRules(db, user.id);

  if (!streakRules.customRewardEnabled) {
    return NextResponse.json(
      { ok: false, error: 'Recompensa pessoal não está ativada.' },
      { status: 400 }
    );
  }

  const idealRow = await db
    .prepare(
      `SELECT COUNT(*) AS total FROM (
         SELECT logical_date, SUM(points) AS day_pts
           FROM habit_events
          WHERE (user_id = ? OR scope = 'household')
            AND deleted_at IS NULL
          GROUP BY logical_date
         HAVING day_pts >= ?
       )`
    )
    .bind(user.id, streakRules.idealPoints)
    .first<{ total: number }>();

  const idealDaysTotal = Number(idealRow?.total ?? 0);
  const currentBonus = evaluateBonusProgress({
    streakRules,
    idealDaysTotal,
  });

  if (!currentBonus.customRewardCanRedeem) {
    return NextResponse.json(
      {
        ok: false,
        error: `Você precisa de ${currentBonus.customRewardTargetDays} Dias Estrela disponíveis para resgatar.`,
      },
      { status: 400 }
    );
  }

  const nextCount = streakRules.customRewardRedeemedCount + 1;
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO user_streak_rules
         (user_id, floor_points, ideal_points, require_mandatory_for_floor,
          bonus_shield_enabled, bonus_ideal_days_for_shield, max_shields,
          custom_reward_enabled, custom_reward_title, custom_reward_target_days,
          custom_reward_redeemed_count, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         custom_reward_redeemed_count = excluded.custom_reward_redeemed_count,
         updated_at = excluded.updated_at`
    )
    .bind(
      user.id,
      streakRules.floorPoints,
      streakRules.idealPoints,
      streakRules.requireMandatoryForFloor ? 1 : 0,
      streakRules.bonusShieldEnabled ? 1 : 0,
      streakRules.bonusIdealDaysForShield,
      streakRules.maxShields,
      streakRules.customRewardEnabled ? 1 : 0,
      streakRules.customRewardTitle,
      streakRules.customRewardTargetDays,
      nextCount,
      nowIso
    )
    .run();

  const updatedRules = { ...streakRules, customRewardRedeemedCount: nextCount };
  const bonus = evaluateBonusProgress({
    streakRules: updatedRules,
    idealDaysTotal,
  });

  return NextResponse.json({
    ok: true,
    streakRules: updatedRules,
    bonusProgress: bonus,
  });
}
