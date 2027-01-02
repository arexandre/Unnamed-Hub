import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

function parseOptionalMetric(value: unknown, min: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Math.round(num * 100) / 100;
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'academia' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const weightKg = parseOptionalMetric(body.weightKg, 20, 400);
  if (weightKg === null) {
    return NextResponse.json({ ok: false, error: 'Informe um peso válido (kg).' }, { status: 400 });
  }

  const bodyFatPct = parseOptionalMetric(body.bodyFatPct, 1, 75);
  const muscleMassKg = parseOptionalMetric(body.muscleMassKg, 5, 250);
  const waterPct = parseOptionalMetric(body.waterPct, 20, 85);
  const measuredDate =
    typeof body.measuredDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.measuredDate)
      ? body.measuredDate
      : getLogicalDate(new Date());
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';

  const id = createId('bio');
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO gym_body_metrics
         (id, user_id, measured_date, weight_kg, body_fat_pct, muscle_mass_kg, water_pct, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, user.id, measuredDate, weightKg, bodyFatPct, muscleMassKg, waterPct, notes, nowIso)
    .run();

  return NextResponse.json(
    {
      ok: true,
      metric: {
        id,
        measuredDate,
        weightKg,
        bodyFatPct,
        muscleMassKg,
        waterPct,
        notes,
        createdAt: nowIso,
      },
    },
    { status: 201 }
  );
}
