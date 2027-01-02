import { NextResponse } from 'next/server';
import { authorizeInaraV2, upsertShortcut } from '@/core/inara/inaraV2Handlers';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.command !== 'string' || typeof body.responseText !== 'string') {
    return NextResponse.json(
      { ok: false, error: 'Comando e texto de resposta são obrigatórios.' },
      { status: 400 }
    );
  }

  const shortcut = await upsertShortcut(auth.db, auth.user.id, {
    id: typeof body.id === 'string' ? body.id : undefined,
    command: body.command,
    title: typeof body.title === 'string' ? body.title : body.command,
    responseText: body.responseText,
    isActive: typeof body.isActive === 'boolean' ? body.isActive : true,
  });

  return NextResponse.json({ ok: true, shortcut });
}

export async function DELETE(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const id = url.searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: 'ID obrigatório.' }, { status: 400 });
  }

  await auth.db.prepare(`DELETE FROM inara_shortcuts WHERE id = ?`).bind(id).run();
  return NextResponse.json({ ok: true });
}
