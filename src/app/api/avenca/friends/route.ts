import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { loadSharedConnections, loadUserProductsFull } from '@/core/avenca/d1Store';
import type { SkinType } from '@/core/avenca/types';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_SKIN_TYPES = new Set<SkinType>(['mista', 'oleosa', 'seca', 'sensivel', 'normal']);

function makeInviteCode(username: string): string {
  const clean = username.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'HUB';
  return `AVN-${clean}`;
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const [connections, myProducts] = await Promise.all([
    loadSharedConnections(auth.db, auth.user.id),
    loadUserProductsFull(auth.db, auth.user.id),
  ]);

  const friendSharedProducts: Record<string, ReturnType<typeof Array.prototype.slice>> = {};
  for (const conn of connections) {
    if (conn.friendUserId) {
      const fProds = await loadUserProductsFull(auth.db, conn.friendUserId);
      friendSharedProducts[conn.id] = fProds.filter(
        (p) => p.isShared && p.status !== 'archived' && !p.quarantined
      );
    }
  }

  return NextResponse.json({
    ok: true,
    inviteCode: makeInviteCode(auth.user.username),
    connections,
    mySharedProducts: myProducts.filter(
      (p) => p.isShared && p.status !== 'archived' && !p.quarantined
    ),
    friendSharedProducts,
  });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    mode?: unknown;
    inviteOrUsername?: unknown;
    friendName?: unknown;
    friendSkinType?: unknown;
    notes?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const id = createId('avfr');

  if (body.mode === 'hub_code' || typeof body.inviteOrUsername === 'string') {
    const raw =
      typeof body.inviteOrUsername === 'string' ? body.inviteOrUsername.trim() : '';
    if (raw) {
      const cleanUsername = raw.replace(/^AVN-/i, '').trim().toLowerCase();
      if (cleanUsername === auth.user.username.toLowerCase()) {
        return NextResponse.json(
          { ok: false, error: 'Você não pode adicionar seu próprio código.' },
          { status: 400 }
        );
      }

      const targetUser = await auth.db
        .prepare(
          `SELECT id, username, display_name
             FROM users
            WHERE LOWER(username) = ? AND role != 'admin'`
        )
        .bind(cleanUsername)
        .first<{ id: string; username: string; display_name: string }>();

      if (!targetUser) {
        return NextResponse.json(
          { ok: false, error: 'Nenhum usuário pessoal encontrado com este código/usuário.' },
          { status: 404 }
        );
      }

      const targetProfile = await auth.db
        .prepare('SELECT skin_type FROM avenca_profiles WHERE user_id = ?')
        .bind(targetUser.id)
        .first<{ skin_type: SkinType }>()
        .catch(() => null);

      const friendSkinType: SkinType =
        targetProfile?.skin_type && VALID_SKIN_TYPES.has(targetProfile.skin_type)
          ? targetProfile.skin_type
          : 'mista';

      await auth.db
        .prepare(
          `INSERT INTO avenca_shared_connections
             (id, user_id, friend_user_id, friend_name, friend_skin_type, notes, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'accepted', ?)`
        )
        .bind(
          id,
          auth.user.id,
          targetUser.id,
          targetUser.display_name || targetUser.username,
          friendSkinType,
          `Conectado via Hub (@${targetUser.username})`,
          nowIso
        )
        .run();

      return NextResponse.json({ ok: true, id }, { status: 201 });
    }
  }

  const friendName =
    typeof body.friendName === 'string' ? body.friendName.trim().slice(0, 60) : '';
  if (!friendName) {
    return NextResponse.json(
      { ok: false, error: 'Informe o nome do perfil de amigo ou um código AVN.' },
      { status: 400 }
    );
  }

  const friendSkinType: SkinType =
    typeof body.friendSkinType === 'string' && VALID_SKIN_TYPES.has(body.friendSkinType as SkinType)
      ? (body.friendSkinType as SkinType)
      : 'mista';
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 240) : '';

  await auth.db
    .prepare(
      `INSERT INTO avenca_shared_connections
         (id, user_id, friend_user_id, friend_name, friend_skin_type, notes, status, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'accepted', ?)`
    )
    .bind(id, auth.user.id, friendName, friendSkinType, notes, nowIso)
    .run();

  return NextResponse.json({ ok: true, id }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const id = url.searchParams.get('id')?.trim() ?? '';
  if (!id) {
    return NextResponse.json({ ok: false, error: 'id obrigatório.' }, { status: 400 });
  }

  await auth.db
    .prepare(
      `UPDATE avenca_shared_connections
          SET status = 'revoked'
        WHERE id = ? AND user_id = ?`
    )
    .bind(id, auth.user.id)
    .run();

  return NextResponse.json({ ok: true });
}
