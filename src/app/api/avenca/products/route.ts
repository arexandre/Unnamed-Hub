import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';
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
      bottleStyle,
      bottleTone,
      status,
      openedAt,
      expiresAt,
      notes,
      nowIso,
      nowIso
    )
    .run();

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
      },
    },
    { status: 201 }
  );
}
