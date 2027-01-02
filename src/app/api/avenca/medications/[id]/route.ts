import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: {
    name?: unknown;
    category?: unknown;
    photosensitiveAlert?: unknown;
    barrierImpact?: unknown;
    active?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare('SELECT * FROM avenca_medications WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .first<{
      id: string;
      name: string;
      category: string;
      photosensitive_alert: number;
      barrier_impact: string;
      active: number;
    }>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Medicamento não encontrado.' }, { status: 404 });
  }

  const name =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 80)
      : existing.name;
  const category =
    typeof body.category === 'string' && body.category.trim()
      ? body.category.trim().slice(0, 40)
      : existing.category;
  const photosensitiveAlert =
    typeof body.photosensitiveAlert === 'boolean'
      ? body.photosensitiveAlert
        ? 1
        : 0
      : existing.photosensitive_alert;
  const barrierImpact =
    typeof body.barrierImpact === 'string'
      ? body.barrierImpact.trim().slice(0, 200)
      : existing.barrier_impact;
  const active =
    typeof body.active === 'boolean' ? (body.active ? 1 : 0) : existing.active;

  await auth.db
    .prepare(
      `UPDATE avenca_medications
          SET name = ?, category = ?, photosensitive_alert = ?, barrier_impact = ?, active = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(name, category, photosensitiveAlert, barrierImpact, active, id, auth.user.id)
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
    .prepare('DELETE FROM avenca_medications WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();

  return NextResponse.json({ ok: true });
}
