import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

export async function PUT(
  request: Request,
  context: { params: Promise<{ sectorKey: string }> }
) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const { sectorKey } = await context.params;
  let body: { title?: unknown; toneOverride?: unknown; contentMd?: unknown };
  try {
    body = (await request.json()) as {
      title?: unknown;
      toneOverride?: unknown;
      contentMd?: unknown;
    };
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare(
      `SELECT id, title, tone_override, content_md, version
         FROM ai_memory_docs
        WHERE user_id = ? AND sector_key = ?`
    )
    .bind(auth.user.id, sectorKey)
    .first<{
      id: string;
      title: string;
      tone_override: string;
      content_md: string;
      version: number;
    }>();

  const nowIso = new Date().toISOString();
  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim()
      : existing?.title ?? sectorKey;
  const toneOverride =
    typeof body.toneOverride === 'string' ? body.toneOverride.trim() : existing?.tone_override ?? '';
  const contentMd =
    typeof body.contentMd === 'string' ? body.contentMd : existing?.content_md ?? '';
  const nextVersion = existing ? (existing.version ?? 1) + 1 : 1;

  if (existing) {
    await auth.db
      .prepare(
        `UPDATE ai_memory_docs
            SET title = ?, tone_override = ?, content_md = ?, version = ?, updated_at = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(title, toneOverride, contentMd, nextVersion, nowIso, existing.id, auth.user.id)
      .run();
  } else {
    await auth.db
      .prepare(
        `INSERT INTO ai_memory_docs
           (id, user_id, sector_key, title, tone_override, content_md, version, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .bind(createId('mem'), auth.user.id, sectorKey, title, toneOverride, contentMd, nowIso)
      .run();
  }

  return NextResponse.json({
    ok: true,
    doc: {
      sectorKey,
      title,
      toneOverride,
      contentMd,
      version: nextVersion,
      updatedAt: nowIso,
    },
  });
}
