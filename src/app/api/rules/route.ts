import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { loadUserRules, saveUserModuleRule, saveUserStreakRules } from '@/core/db/rulesService';
import type { RuleModuleKey, StreakRulesConfig } from '@/core/rules/moduleRules';

export const dynamic = 'force-dynamic';

const VALID_MODULE_KEYS = new Set<RuleModuleKey>([
  'academia',
  'avenca',
  'companero',
  'leitura',
  'inara',
]);

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const { streakRules, moduleRules } = await loadUserRules(auth.db, auth.user.id);
  return NextResponse.json({
    ok: true,
    streakRules,
    moduleRules,
  });
}

export async function PATCH(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  let body: {
    streakRules?: Partial<StreakRulesConfig>;
    moduleKey?: unknown;
    moduleConfig?: unknown;
    moduleRules?: Partial<Record<RuleModuleKey, unknown>>;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  if (body.streakRules && typeof body.streakRules === 'object') {
    await saveUserStreakRules(auth.db, auth.user.id, body.streakRules);
  }

  if (typeof body.moduleKey === 'string' && VALID_MODULE_KEYS.has(body.moduleKey as RuleModuleKey)) {
    await saveUserModuleRule(
      auth.db,
      auth.user.id,
      body.moduleKey as RuleModuleKey,
      body.moduleConfig
    );
  }

  if (body.moduleRules && typeof body.moduleRules === 'object') {
    for (const [k, v] of Object.entries(body.moduleRules)) {
      if (VALID_MODULE_KEYS.has(k as RuleModuleKey)) {
        await saveUserModuleRule(auth.db, auth.user.id, k as RuleModuleKey, v);
      }
    }
  }

  const updated = await loadUserRules(auth.db, auth.user.id);
  return NextResponse.json({
    ok: true,
    streakRules: updated.streakRules,
    moduleRules: updated.moduleRules,
  });
}
