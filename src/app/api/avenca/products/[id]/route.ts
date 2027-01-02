import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  AVENCA_BOTTLE_STYLES,
  AVENCA_BOTTLE_TONES,
  AVENCA_CATEGORIES,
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

interface ProductRow {
  id: string;
  user_id: string;
  name: string;
  brand: string;
  category: AvencaProductCategory;
  bottle_style: AvencaBottleStyle;
  bottle_tone: AvencaBottleTone;
  status: AvencaProductStatus;
  opened_at: string | null;
  expires_at: string | null;
  restock_count: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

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
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare('SELECT * FROM avenca_products WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .first<ProductRow>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Produto não encontrado.' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  const logicalToday = getLogicalDate(new Date());

  if (body.action === 'restock') {
    const nextRestock = Number(existing.restock_count ?? 0) + 1;
    await auth.db
      .prepare(
        `UPDATE avenca_products
            SET status = 'active', restock_count = ?, opened_at = ?, updated_at = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(nextRestock, logicalToday, nowIso, id, auth.user.id)
      .run();

    return NextResponse.json({
      ok: true,
      restockCount: nextRestock,
      status: 'active',
      openedAt: logicalToday,
    });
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
      : existing.bottle_style;
  const bottleTone =
    typeof body.bottleTone === 'string' && VALID_TONES.has(body.bottleTone)
      ? (body.bottleTone as AvencaBottleTone)
      : existing.bottle_tone;
  const status =
    typeof body.status === 'string' && VALID_STATUS.has(body.status)
      ? (body.status as AvencaProductStatus)
      : existing.status;
  const openedAt =
    body.openedAt === null
      ? null
      : typeof body.openedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.openedAt)
      ? body.openedAt
      : existing.opened_at;
  const expiresAt =
    body.expiresAt === null || body.expiresAt === ''
      ? null
      : typeof body.expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expiresAt)
      ? body.expiresAt
      : existing.expires_at;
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
      bottleStyle,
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
    .prepare('DELETE FROM avenca_routine_steps WHERE product_id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();
  await auth.db
    .prepare('DELETE FROM avenca_products WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();

  return NextResponse.json({ ok: true });
}
