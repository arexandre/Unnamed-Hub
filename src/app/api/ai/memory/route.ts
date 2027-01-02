import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const res = await auth.db
    .prepare(
      `SELECT id, sector_key, title, tone_override, content_md, version, updated_at
         FROM ai_memory_docs
        WHERE user_id = ?
        ORDER BY CASE WHEN sector_key = 'core_perfil' THEN 0 ELSE 1 END, title ASC`
    )
    .bind(auth.user.id)
    .all();

  const docs = (res.results ?? []).map((row: Record<string, unknown>) => ({
    id: row.id,
    sectorKey: row.sector_key,
    title: row.title,
    toneOverride: row.tone_override,
    contentMd: row.content_md,
    version: row.version,
    updatedAt: row.updated_at,
  }));

  return NextResponse.json({ ok: true, docs });
}
