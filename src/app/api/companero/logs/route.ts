import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { insertHabitEvent } from '@/core/db/habitEventHelper';
import { createId } from '@/core/id';
import type { MealSlotKey, NutritionLogSlot } from '@/core/sprint2/companero';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

const VALID_MEAL_SLOTS = new Set<string>(['cafe', 'almoco', 'lanche', 'jantar', 'ceia']);

interface PresetRow {
  id: string;
  title: string;
  meal_slot: MealSlotKey;
  kcal: number;
  protein_g: number;
  use_count: number;
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'companero' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const businessDate =
    typeof body.businessDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.businessDate)
      ? body.businessDate
      : getLogicalDate(new Date());
  const nowIso = new Date().toISOString();

  const logType: 'meal' | 'water' = body.logType === 'water' ? 'water' : 'meal';

  if (logType === 'water') {
    const waterMl = Math.round(Number(body.waterMl));
    if (!Number.isFinite(waterMl) || waterMl <= 0 || waterMl > 5000) {
      return NextResponse.json(
        { ok: false, error: 'Informe um volume de água válido (1 a 5000 ml).' },
        { status: 400 }
      );
    }

    const id = createId('nl');
    const title = `Água (+${waterMl} ml)`;
    const evt = await insertHabitEvent(db, {
      userId: user.id,
      moduleId: 'companero',
      actionType: 'hidratacao',
      points: 1,
      logicalDate: businessDate,
      payload: { label: title, logId: id, waterMl },
      createdAt: nowIso,
    });

    await db
      .prepare(
        `INSERT INTO nutrition_logs
           (id, user_id, business_date, log_type, meal_slot, title, kcal, protein_g, water_ml, habit_event_id, deleted_at, created_at)
         VALUES (?, ?, ?, 'water', 'agua', ?, 0, 0, ?, ?, NULL, ?)`
      )
      .bind(id, user.id, businessDate, title, waterMl, evt.eventId, nowIso)
      .run();

    return NextResponse.json(
      {
        ok: true,
        log: {
          id,
          businessDate,
          logType: 'water',
          mealSlot: 'agua' as NutritionLogSlot,
          title,
          kcal: 0,
          proteinG: 0,
          waterMl,
          habitEventId: evt.eventId,
          createdAt: nowIso,
        },
        eventId: evt.eventId,
        clientEventId: evt.clientEventId,
      },
      { status: 201 }
    );
  }

  let title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  let mealSlot: MealSlotKey =
    typeof body.mealSlot === 'string' && VALID_MEAL_SLOTS.has(body.mealSlot)
      ? (body.mealSlot as MealSlotKey)
      : 'almoco';
  let kcal = Math.max(0, Math.min(6000, Math.round(Number(body.kcal ?? 0) || 0)));
  let proteinG = Math.max(
    0,
    Math.min(400, Math.round((Number(String(body.proteinG ?? 0).replace(',', '.')) || 0) * 10) / 10)
  );

  let usedPresetId: string | null = null;
  if (typeof body.presetId === 'string' && body.presetId.trim()) {
    const preset = await db
      .prepare(
        `SELECT id, title, meal_slot, kcal, protein_g, use_count
           FROM nutrition_presets
          WHERE id = ? AND user_id = ?`
      )
      .bind(body.presetId.trim(), user.id)
      .first<PresetRow>();
    if (!preset) {
      return NextResponse.json({ ok: false, error: 'Favorito não encontrado.' }, { status: 404 });
    }
    usedPresetId = preset.id;
    title = preset.title;
    mealSlot = preset.meal_slot;
    kcal = Math.max(0, Math.round(Number(preset.kcal ?? 0)));
    proteinG = Math.max(0, Math.round(Number(preset.protein_g ?? 0) * 10) / 10);

    await db
      .prepare(
        `UPDATE nutrition_presets
            SET use_count = use_count + 1, updated_at = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(nowIso, preset.id, user.id)
      .run();
  }

  if (!title) {
    return NextResponse.json({ ok: false, error: 'Informe o nome da refeição.' }, { status: 400 });
  }

  let savedPreset = null;
  if (!usedPresetId && body.savePreset === true) {
    const presetId = createId('npr');
    await db
      .prepare(
        `INSERT INTO nutrition_presets
           (id, user_id, title, meal_slot, kcal, protein_g, use_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .bind(presetId, user.id, title, mealSlot, kcal, proteinG, nowIso, nowIso)
      .run();
    savedPreset = {
      id: presetId,
      title,
      mealSlot,
      kcal,
      proteinG,
      useCount: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  const id = createId('nl');
  const evt = await insertHabitEvent(db, {
    userId: user.id,
    moduleId: 'companero',
    actionType: 'refeicao',
    points: 1,
    logicalDate: businessDate,
    payload: { label: title, logId: id, mealSlot, kcal, proteinG },
    createdAt: nowIso,
  });

  await db
    .prepare(
      `INSERT INTO nutrition_logs
         (id, user_id, business_date, log_type, meal_slot, title, kcal, protein_g, water_ml, habit_event_id, deleted_at, created_at)
       VALUES (?, ?, ?, 'meal', ?, ?, ?, ?, 0, ?, NULL, ?)`
    )
    .bind(id, user.id, businessDate, mealSlot, title, kcal, proteinG, evt.eventId, nowIso)
    .run();

  return NextResponse.json(
    {
      ok: true,
      log: {
        id,
        businessDate,
        logType: 'meal',
        mealSlot,
        title,
        kcal,
        proteinG,
        waterMl: 0,
        habitEventId: evt.eventId,
        createdAt: nowIso,
      },
      savedPreset,
      eventId: evt.eventId,
      clientEventId: evt.clientEventId,
    },
    { status: 201 }
  );
}
