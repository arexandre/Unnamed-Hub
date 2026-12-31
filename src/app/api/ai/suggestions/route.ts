import { NextResponse } from 'next/server';
import { getAiPublicStatus } from '@/core/ai/geminiClient';
import { requireAuth } from '@/core/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const res = await auth.db
    .prepare(
      `SELECT id, user_id, suggestion_type, title, description, payload_json, status, created_at, resolved_at
         FROM ai_suggestions
        WHERE user_id = ?
        ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC
        LIMIT 50`
    )
    .bind(auth.user.id)
    .all();

  const suggestions = (res.results ?? []).map((row: Record<string, unknown>) => ({
    id: row.id,
    suggestionType: row.suggestion_type,
    title: row.title,
    description: row.description,
    payloadJson: row.payload_json,
    status: row.status,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  }));

  return NextResponse.json({ ok: true, suggestions });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  if (!auth.user.aiEnabled) {
    return NextResponse.json(
      { ok: false, error: 'A Central da IA não está habilitada para este usuário.' },
      { status: 403 }
    );
  }

  const aiStatus = await getAiPublicStatus();
  if (!aiStatus.aiEnabled) {
    return NextResponse.json(
      {
        ok: false,
        code: 'AI_DISABLED',
        error: 'IA dormente neste sprint (AI_FEATURES_ENABLED=false). Nenhuma chamada ao Gemini foi feita.',
      },
      { status: 409 }
    );
  }

  return NextResponse.json(
    { ok: false, error: 'Geração automática será ativada em sprint futuro.' },
    { status: 501 }
  );
}
