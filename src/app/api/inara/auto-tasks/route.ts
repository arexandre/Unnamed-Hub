import { NextResponse } from 'next/server';
import { fetchWeatherForCity } from '@/core/avenca/weather';
import {
  AUTO_TASK_TEMPLATES,
  buildAutoTaskRuleFromTemplate,
  loadAutoTaskRules,
  loadHouseWeatherCity,
  materializeDueAutoTasks,
  sanitizeAutoTaskRule,
  saveAutoTaskRules,
  saveHouseWeatherCity,
} from '@/core/inara/autoTasks';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const [rules, weatherCity] = await Promise.all([
    loadAutoTaskRules(auth.db),
    loadHouseWeatherCity(auth.db),
  ]);

  return NextResponse.json({
    ok: true,
    rules,
    weatherCity,
    templates: AUTO_TASK_TEMPLATES,
  });
}

export async function POST(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  if (body.action === 'materialize') {
    const todayIso = getLogicalDate(new Date());
    const city = await loadHouseWeatherCity(auth.db);
    const weather = await fetchWeatherForCity({ city }).catch(() => null);
    const outcome = await materializeDueAutoTasks(auth.db, todayIso, {
      actorUserId: auth.user.id,
      rainProbabilityPct: weather?.precipitationProbabilityPct ?? 0,
    });
    const rules = await loadAutoTaskRules(auth.db);
    return NextResponse.json({ ok: true, ...outcome, rules });
  }

  const current = await loadAutoTaskRules(auth.db);

  if (typeof body.templateKey === 'string' && body.templateKey.trim()) {
    const created = buildAutoTaskRuleFromTemplate(body.templateKey.trim());
    if (!created) {
      return NextResponse.json({ ok: false, error: 'Modelo não encontrado.' }, { status: 404 });
    }
    const next = await saveAutoTaskRules(auth.db, [...current, created], auth.user.id);
    return NextResponse.json({ ok: true, rule: created, rules: next }, { status: 201 });
  }

  const created = sanitizeAutoTaskRule(body);
  if (!created) {
    return NextResponse.json({ ok: false, error: 'Título da rotina obrigatório.' }, { status: 400 });
  }

  const next = await saveAutoTaskRules(auth.db, [...current, created], auth.user.id);
  return NextResponse.json({ ok: true, rule: created, rules: next }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  let weatherCity: string | undefined;
  if (typeof body.weatherCity === 'string') {
    weatherCity = await saveHouseWeatherCity(auth.db, body.weatherCity, auth.user.id);
  }

  if (typeof body.id === 'string' && body.id.trim()) {
    const current = await loadAutoTaskRules(auth.db);
    const idx = current.findIndex((r) => r.id === body.id);
    if (idx === -1) {
      return NextResponse.json({ ok: false, error: 'Regra não encontrada.' }, { status: 404 });
    }
    const merged = sanitizeAutoTaskRule({ ...current[idx], ...body, id: current[idx].id });
    if (!merged) {
      return NextResponse.json({ ok: false, error: 'Dados inválidos.' }, { status: 400 });
    }
    const updated = [...current];
    updated[idx] = merged;
    const saved = await saveAutoTaskRules(auth.db, updated, auth.user.id);
    return NextResponse.json({ ok: true, rule: merged, rules: saved, weatherCity });
  }

  const rules = await loadAutoTaskRules(auth.db);
  return NextResponse.json({ ok: true, rules, weatherCity });
}

export async function DELETE(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const id = url.searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: 'id obrigatório.' }, { status: 400 });
  }

  const current = await loadAutoTaskRules(auth.db);
  const filtered = current.filter((r) => r.id !== id);
  const saved = await saveAutoTaskRules(auth.db, filtered, auth.user.id);
  return NextResponse.json({ ok: true, rules: saved });
}
