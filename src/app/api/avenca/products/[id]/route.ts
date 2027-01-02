import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { ACTIVES_COMPENDIUM, findActiveIngredient } from '@/core/avenca/activesCompendium';
import {
  loadUserProductsFull,
  setProductShapeOverride,
  upsertProductMeta,
} from '@/core/avenca/d1Store';
import { runAvencaGeminiCall } from '@/core/avenca/hubAdapter';
import type { BodyZone, PaoMonths, UsagePeriod } from '@/core/avenca/types';
import {
  AVENCA_BOTTLE_STYLES,
  AVENCA_BOTTLE_TONES,
  AVENCA_CATEGORIES,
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: {
    action?: unknown;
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
    quarantined?: unknown;
    incompatibleReason?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const allProducts = await loadUserProductsFull(auth.db, auth.user.id);
  const existing = allProducts.find((p) => p.id === id);

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Produto não encontrado.' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  const logicalToday = getLogicalDate(new Date());

  if (body.action === 'restock') {
    const nextRestock = Number(existing.restockCount ?? 0) + 1;
    await auth.db
      .prepare(
        `UPDATE avenca_products
            SET status = 'active', restock_count = ?, opened_at = ?, updated_at = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(nextRestock, logicalToday, nowIso, id, auth.user.id)
      .run();

    await upsertProductMeta(auth.db, {
      ...existing,
      productId: id,
      userId: auth.user.id,
      usageCount: 0,
      restockedAt: nowIso,
    });

    return NextResponse.json({
      ok: true,
      restockCount: nextRestock,
      status: 'active',
      openedAt: logicalToday,
      usageCount: 0,
    });
  }

  if (body.action === 'quarantine') {
    const reason =
      typeof body.incompatibleReason === 'string' && body.incompatibleReason.trim()
        ? body.incompatibleReason.trim().slice(0, 260)
        : '';
    if (!reason) {
      return NextResponse.json(
        { ok: false, error: 'Informe o motivo para mover para Incompatíveis.' },
        { status: 400 }
      );
    }

    await upsertProductMeta(auth.db, {
      ...existing,
      productId: id,
      userId: auth.user.id,
      quarantined: true,
      inRoutine: false,
      incompatibleReason: reason,
      incompatibleAt: nowIso,
    });

    return NextResponse.json({ ok: true, quarantined: true });
  }

  if (body.action === 'restore_quarantine') {
    await upsertProductMeta(auth.db, {
      ...existing,
      productId: id,
      userId: auth.user.id,
      quarantined: false,
      incompatibleReason: '',
      incompatibleAt: null,
    });
    return NextResponse.json({ ok: true, quarantined: false });
  }

  const name =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 80)
      : existing.name;
  const brand =
    typeof body.brand === 'string' ? body.brand.trim().slice(0, 60) : existing.brand;
  const category =
    typeof body.category === 'string' && VALID_CATEGORIES.has(body.category)
      ? (body.category as AvencaProductCategory)
      : existing.category;
  const bottleStyle =
    typeof body.bottleStyle === 'string' && VALID_STYLES.has(body.bottleStyle)
      ? (body.bottleStyle as AvencaBottleStyle)
      : existing.bottleStyle;
  const bottleTone =
    typeof body.bottleTone === 'string' && VALID_TONES.has(body.bottleTone)
      ? (body.bottleTone as AvencaBottleTone)
      : existing.bottleTone;
  const status =
    typeof body.status === 'string' && VALID_STATUS.has(body.status)
      ? (body.status as AvencaProductStatus)
      : existing.status;
  const openedAt =
    body.openedAt === null
      ? null
      : typeof body.openedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.openedAt)
      ? body.openedAt
      : existing.openedAt;
  const expiresAt =
    body.expiresAt === null || body.expiresAt === ''
      ? null
      : typeof body.expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expiresAt)
      ? body.expiresAt
      : existing.expiresAt;
  const notes =
    typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : existing.notes;

  await auth.db
    .prepare(
      `UPDATE avenca_products
          SET name = ?, brand = ?, category = ?, bottle_style = ?, bottle_tone = ?,
              status = ?, opened_at = ?, expires_at = ?, notes = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(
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
      id,
      auth.user.id
    )
    .run();

  await setProductShapeOverride(auth.db, auth.user.id, id, bottleStyle);

  const keyActives = Array.isArray(body.keyActives)
    ? body.keyActives.filter((a): a is string => typeof a === 'string' && a.trim().length > 0).slice(0, 8)
    : existing.keyActives;
  const activeIngredient =
    typeof body.activeIngredient === 'string'
      ? body.activeIngredient.trim().slice(0, 120)
      : Array.isArray(body.keyActives)
      ? keyActives
          .map((k) => ACTIVES_COMPENDIUM[k as keyof typeof ACTIVES_COMPENDIUM]?.name ?? k)
          .join(', ')
      : existing.activeIngredient;

  let intensityLevel: 1 | 2 | 3 =
    body.intensityLevel === 3
      ? 3
      : body.intensityLevel === 2
      ? 2
      : body.intensityLevel === 1
      ? 1
      : existing.intensityLevel;
  let intensityPendingAi =
    typeof body.intensityPendingAi === 'boolean'
      ? body.intensityPendingAi
      : existing.intensityPendingAi;

  if (body.intensityPendingAi === true) {
    let fallback: 1 | 2 | 3 = category === 'acido' ? 3 : 1;
    for (const k of keyActives) {
      const f = findActiveIngredient(k);
      if (f && f.intensityLevel > fallback) fallback = f.intensityLevel;
    }
    intensityLevel = fallback;
    try {
      const aiRes = await runAvencaGeminiCall({
        db: auth.db,
        user: auth.user,
        tier: 'lite',
        systemInstruction:
          'Classifique a intensidade dermatológica de um cosmético em 1 (suave), 2 (moderado) ou 3 (forte). Responda apenas JSON {"intensityLevel":1|2|3}.',
        prompt: JSON.stringify({ name, brand, category, keyActives, notes }),
      });
      const match = aiRes.text.match(/"intensityLevel"\s*:\s*([123])/);
      if (match) {
        const parsed = Number(match[1]);
        if (parsed === 1 || parsed === 2 || parsed === 3) {
          intensityLevel = parsed;
          intensityPendingAi = false;
        }
      }
    } catch {
      // keep fallback
    }
  }

  const nextVolume =
    typeof body.volume === 'string' && body.volume.trim()
      ? body.volume.trim().slice(0, 24)
      : existing.volume;
  const nextBodyZone: BodyZone =
    typeof body.bodyZone === 'string' && VALID_ZONES.has(body.bodyZone)
      ? (body.bodyZone as BodyZone)
      : existing.bodyZone;
  const nextAccentColor =
    body.accentColor === null
      ? null
      : typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor.trim())
      ? body.accentColor.trim()
      : existing.accentColor;
  const nextUsagePeriod: UsagePeriod[] = Array.isArray(body.usagePeriod)
    ? (body.usagePeriod.filter((u): u is string => typeof u === 'string' && VALID_PERIODS.has(u)) as UsagePeriod[])
    : existing.usagePeriod;
  const nextWait =
    typeof body.waitTimeSeconds === 'number' && Number.isFinite(body.waitTimeSeconds)
      ? Math.max(0, Math.min(1800, Math.round(body.waitTimeSeconds)))
      : existing.waitTimeSeconds;
  const nextInRoutine =
    typeof body.inRoutine === 'boolean' ? body.inRoutine : existing.inRoutine;
  const rawPao = Number(body.paoMonths ?? existing.paoMonths);
  const nextPao: PaoMonths = rawPao === 3 || rawPao === 6 ? rawPao : 12;
  const nextHoly =
    typeof body.isHolyGrail === 'boolean' ? body.isHolyGrail : existing.isHolyGrail;
  const nextShared =
    typeof body.isShared === 'boolean' ? body.isShared : existing.isShared;
  const nextQuarantined =
    typeof body.quarantined === 'boolean' ? body.quarantined : existing.quarantined;
  const nextIncompatibleReason =
    typeof body.incompatibleReason === 'string'
      ? body.incompatibleReason.trim().slice(0, 260)
      : existing.incompatibleReason;

  await upsertProductMeta(auth.db, {
    productId: id,
    userId: auth.user.id,
    volume: nextVolume,
    bodyZone: nextBodyZone,
    accentColor: nextAccentColor,
    activeIngredient,
    keyActives,
    usagePeriod: nextUsagePeriod,
    intensityLevel,
    intensityPendingAi,
    waitTimeSeconds: nextWait,
    inRoutine: nextInRoutine,
    usageCount: existing.usageCount,
    paoMonths: nextPao,
    isHolyGrail: nextHoly,
    isShared: nextShared,
    quarantined: nextQuarantined,
    incompatibleReason: nextIncompatibleReason,
    incompatibleAt: nextQuarantined ? existing.incompatibleAt ?? nowIso : null,
    restockedAt: existing.restockedAt,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  await auth.db
    .prepare('DELETE FROM avenca_playlist_products WHERE product_id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();
  await auth.db
    .prepare('DELETE FROM avenca_routine_steps WHERE product_id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();
  await auth.db
    .prepare('DELETE FROM avenca_product_meta WHERE product_id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();
  await auth.db
    .prepare('DELETE FROM avenca_products WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();
  await setProductShapeOverride(auth.db, auth.user.id, id, null);

  return NextResponse.json({ ok: true });
}
