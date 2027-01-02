import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { ACTIVES_COMPENDIUM, findActiveIngredient } from '@/core/avenca/activesCompendium';
import { setProductShapeOverride, upsertProductMeta } from '@/core/avenca/d1Store';
import { runAvencaGeminiCall } from '@/core/avenca/hubAdapter';
import type { BodyZone, PaoMonths, UsagePeriod } from '@/core/avenca/types';
import { createId } from '@/core/id';
import {
  AVENCA_BOTTLE_STYLES,
  AVENCA_BOTTLE_TONES,
  AVENCA_CATEGORIES,
  isOverrideBottleStyle,
  toD1BottleStyle,
  type AvencaBottleStyle,
  type AvencaBottleTone,
  type AvencaProductCategory,
  type AvencaProductStatus,
} from '@/core/sprint4/avenca';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

const VALID_CATEGORIES = new Set<string>(AVENCA_CATEGORIES.map((c) => c.key));
const VALID_STYLES = new Set<string>(AVENCA_BOTTLE_STYLES.map((s) => s.key));
const VALID_TONES = new Set<string>(AVENCA_BOTTLE_TONES.map((t) => t.key));
const VALID_STATUS = new Set<string>(['active', 'low', 'archived']);
const VALID_ZONES = new Set<string>(['face', 'body', 'face_body', 'targeted']);
const VALID_PERIODS = new Set<string>(['day', 'night', 'morning', 'daily', 'weekly', 'occasional']);

function inferIntensityDeterministic(
  keyActives: string[],
  category: AvencaProductCategory
): 1 | 2 | 3 {
  let maxLevel: 1 | 2 | 3 = category === 'acido' ? 3 : 1;
  for (const token of keyActives) {
    const found = findActiveIngredient(token);
    if (found && found.intensityLevel > maxLevel) {
      maxLevel = found.intensityLevel;
    }
  }
  return maxLevel;
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    name?: unknown;
    brand?: unknown;
    category?: unknown;
    bottleStyle?: unknown;
    bottleTone?: unknown;
    status?: unknown;
    openedAt?: unknown;
    expiresAt?: unknown;
    notes?: unknown;
    volume?: unknown;
    bodyZone?: unknown;
    accentColor?: unknown;
    activeIngredient?: unknown;
    keyActives?: unknown;
    usagePeriod?: unknown;
    intensityLevel?: unknown;
    intensityPendingAi?: unknown;
    waitTimeSeconds?: unknown;
    inRoutine?: unknown;
    paoMonths?: unknown;
    isHolyGrail?: unknown;
    isShared?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
  if (!name) {
    return NextResponse.json({ ok: false, error: 'Informe o nome do produto.' }, { status: 400 });
  }

  const brand = typeof body.brand === 'string' ? body.brand.trim().slice(0, 60) : '';
  const category: AvencaProductCategory =
    typeof body.category === 'string' && VALID_CATEGORIES.has(body.category)
      ? (body.category as AvencaProductCategory)
      : 'outro';
  const bottleStyle: AvencaBottleStyle =
    typeof body.bottleStyle === 'string' && VALID_STYLES.has(body.bottleStyle)
      ? (body.bottleStyle as AvencaBottleStyle)
      : 'dropper';
  const bottleTone: AvencaBottleTone =
    typeof body.bottleTone === 'string' && VALID_TONES.has(body.bottleTone)
      ? (body.bottleTone as AvencaBottleTone)
      : 'cobalt';
  const status: AvencaProductStatus =
    typeof body.status === 'string' && VALID_STATUS.has(body.status)
      ? (body.status as AvencaProductStatus)
      : 'active';
  const openedAt =
    typeof body.openedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.openedAt)
      ? body.openedAt
      : getLogicalDate(new Date());
  const expiresAt =
    typeof body.expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expiresAt)
      ? body.expiresAt
      : null;
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';

  const volume =
    typeof body.volume === 'string' && body.volume.trim()
      ? body.volume.trim().slice(0, 24)
      : '30ml';
  const bodyZone: BodyZone =
    typeof body.bodyZone === 'string' && VALID_ZONES.has(body.bodyZone)
      ? (body.bodyZone as BodyZone)
      : 'face';
  const accentColor =
    typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor.trim())
      ? body.accentColor.trim()
      : null;
  const keyActives = Array.isArray(body.keyActives)
    ? body.keyActives.filter((a): a is string => typeof a === 'string' && a.trim().length > 0).slice(0, 8)
    : [];
  const activeIngredient =
    typeof body.activeIngredient === 'string' && body.activeIngredient.trim()
      ? body.activeIngredient.trim().slice(0, 120)
      : keyActives
          .map((id) => ACTIVES_COMPENDIUM[id as keyof typeof ACTIVES_COMPENDIUM]?.name ?? id)
          .join(', ');
  const effectiveUsagePeriod: UsagePeriod[] = Array.isArray(body.usagePeriod)
    ? (body.usagePeriod.filter(
        (u): u is string => typeof u === 'string' && VALID_PERIODS.has(u)
      ) as UsagePeriod[])
    : ['day', 'night'];

  const intensityPendingAi = body.intensityPendingAi === true;
  let intensityLevel: 1 | 2 | 3 =
    body.intensityLevel === 3 ? 3 : body.intensityLevel === 2 ? 2 : 1;
  let resolvedPendingAi = false;

  if (intensityPendingAi) {
    intensityLevel = inferIntensityDeterministic(keyActives, category);
    resolvedPendingAi = true;
    try {
      const aiRes = await runAvencaGeminiCall({
        db: auth.db,
        user: auth.user,
        tier: 'lite',
        systemInstruction:
          'Classifique a intensidade dermatológica de um cosmético em 1 (suave/barreira/FPS), 2 (moderado/vitamina C/niacinamida/azelaico) ou 3 (forte/retinol/AHA/BHA/benzoíla). Responda apenas JSON {"intensityLevel":1|2|3}.',
        prompt: JSON.stringify({ name, brand, category, keyActives, notes }),
      });
      const match = aiRes.text.match(/"intensityLevel"\s*:\s*([123])/);
      if (match) {
        const parsed = Number(match[1]);
        if (parsed === 1 || parsed === 2 || parsed === 3) {
          intensityLevel = parsed;
          resolvedPendingAi = false;
        }
      }
    } catch {
      // Fallback determinístico já aplicado
    }
  }

  const waitTimeSeconds =
    typeof body.waitTimeSeconds === 'number' && Number.isFinite(body.waitTimeSeconds)
      ? Math.max(0, Math.min(1800, Math.round(body.waitTimeSeconds)))
      : 0;
  const inRoutine = body.inRoutine !== false;
  const rawPao = Number(body.paoMonths ?? 12);
  const paoMonths: PaoMonths = rawPao === 3 || rawPao === 6 ? rawPao : 12;
  const isHolyGrail = body.isHolyGrail === true;
  const isShared = body.isShared === true;

  const id = createId('avp');
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `INSERT INTO avenca_products
         (id, user_id, name, brand, category, bottle_style, bottle_tone, status,
          opened_at, expires_at, restock_count, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      name,
      brand,
      category,
      toD1BottleStyle(bottleStyle),
      bottleTone,
      status,
      openedAt,
      expiresAt,
      notes,
      nowIso,
      nowIso
    )
    .run();

  if (isOverrideBottleStyle(bottleStyle)) {
    await setProductShapeOverride(auth.db, auth.user.id, id, bottleStyle);
  }

  await upsertProductMeta(auth.db, {
    productId: id,
    userId: auth.user.id,
    volume,
    bodyZone,
    accentColor,
    activeIngredient,
    keyActives,
    usagePeriod: effectiveUsagePeriod,
    intensityLevel,
    intensityPendingAi: resolvedPendingAi,
    waitTimeSeconds,
    inRoutine,
    usageCount: 0,
    paoMonths,
    isHolyGrail,
    isShared,
    quarantined: false,
    incompatibleReason: '',
    incompatibleAt: null,
    restockedAt: null,
  });

  return NextResponse.json(
    {
      ok: true,
      product: {
        id,
        userId: auth.user.id,
        name,
        brand,
        category,
        bottleStyle,
        bottleTone,
        status,
        openedAt,
        expiresAt,
        restockCount: 0,
        notes,
        createdAt: nowIso,
        updatedAt: nowIso,
        volume,
        bodyZone,
        accentColor,
        activeIngredient,
        keyActives,
        usagePeriod: effectiveUsagePeriod,
        intensityLevel,
        intensityPendingAi: resolvedPendingAi,
        waitTimeSeconds,
        inRoutine,
        usageCount: 0,
        paoMonths,
        isHolyGrail,
        isShared,
        quarantined: false,
        incompatibleReason: '',
        incompatibleAt: null,
        restockedAt: null,
      },
    },
    { status: 201 }
  );
}
