import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { loadUserMedications } from '@/core/avenca/d1Store';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const medications = await loadUserMedications(auth.db, auth.user.id);
  return NextResponse.json({ ok: true, medications });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    name?: unknown;
    category?: unknown;
    photosensitiveAlert?: unknown;
    barrierImpact?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
  if (!name) {
    return NextResponse.json({ ok: false, error: 'Informe o nome do medicamento.' }, { status: 400 });
  }

  const category =
    typeof body.category === 'string' && body.category.trim()
      ? body.category.trim().slice(0, 40)
      : 'geral';
  const photosensitiveAlert = body.photosensitiveAlert === true;
  const barrierImpact =
    typeof body.barrierImpact === 'string' ? body.barrierImpact.trim().slice(0, 200) : '';

  const id = createId('avmed');
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `INSERT INTO avenca_medications
         (id, user_id, name, category, photosensitive_alert, barrier_impact, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .bind(
      id,
      auth.user.id,
      name,
      category,
      photosensitiveAlert ? 1 : 0,
      barrierImpact,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      medication: {
        id,
        userId: auth.user.id,
        name,
        category,
        photosensitiveAlert,
        barrierImpact,
        active: true,
        createdAt: nowIso,
      },
    },
    { status: 201 }
  );
}
