import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { sanitizeAiErrorMessage } from '@/core/ai/config';
import {
  ensureAvencaProfile,
  loadUserMedications,
  loadUserProductsFull,
} from '@/core/avenca/d1Store';
import { runAvencaGeminiCall } from '@/core/avenca/hubAdapter';
import {
  applyGeminiPurchaseGrounding,
  buildPurchaseAdvisorPrompt,
  evaluateCandidateProduct,
  type CandidateTexture,
  type GeminiPurchaseAdvisorPayload,
} from '@/core/avenca/purchaseAdvisor';

export const dynamic = 'force-dynamic';

const VALID_TEXTURES = new Set<CandidateTexture>([
  'aquagel_serum',
  'gel',
  'locao',
  'creme_denso',
  'oleo',
]);

function parseAdvisorJson(rawText: string): GeminiPurchaseAdvisorPayload | null {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  const first = candidate.indexOf('{');
  const last = candidate.lastIndexOf('}');
  const slice = first >= 0 && last > first ? candidate.slice(first, last + 1) : candidate;
  try {
    const parsed = JSON.parse(slice);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as GeminiPurchaseAdvisorPayload;
    }
  } catch {
    return null;
  }
  return null;
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    name?: unknown;
    brand?: unknown;
    texture?: unknown;
    actives?: unknown;
    notes?: unknown;
    useAi?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
  if (!name) {
    return NextResponse.json({ ok: false, error: 'Informe o nome do produto.' }, { status: 400 });
  }

  const texture: CandidateTexture =
    typeof body.texture === 'string' && VALID_TEXTURES.has(body.texture as CandidateTexture)
      ? (body.texture as CandidateTexture)
      : 'aquagel_serum';
  const actives = Array.isArray(body.actives)
    ? body.actives.filter((a): a is string => typeof a === 'string' && a.trim().length > 0).slice(0, 10)
    : [];
  const brand = typeof body.brand === 'string' ? body.brand.trim().slice(0, 60) : '';
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';

  const [profile, products, medications] = await Promise.all([
    ensureAvencaProfile(auth.db, auth.user.id),
    loadUserProductsFull(auth.db, auth.user.id),
    loadUserMedications(auth.db, auth.user.id),
  ]);

  const deterministic = evaluateCandidateProduct({
    candidate: { name, brand, texture, actives, notes },
    profile,
    products,
    medications,
  });

  if (body.useAi !== true) {
    return NextResponse.json({ ok: true, evaluation: deterministic });
  }

  try {
    const cabinetNames = products
      .filter((p) => p.status !== 'archived' && !p.quarantined)
      .map((p) => p.name);

    const { systemInstruction, prompt } = buildPurchaseAdvisorPrompt({
      candidate: { name, brand, texture, actives, notes },
      deterministic,
      profile,
      cabinetNames,
    });

    const aiRes = await runAvencaGeminiCall({
      db: auth.db,
      user: auth.user,
      tier: 'default',
      systemInstruction,
      prompt,
      temperature: 0.25,
      structuredJson: true,
    });

    const parsedAi = parseAdvisorJson(aiRes.text);
    const grounded = applyGeminiPurchaseGrounding(deterministic, parsedAi ?? {
      insight: aiRes.text.slice(0, 600),
    });

    return NextResponse.json({
      ok: true,
      evaluation: grounded,
      aiQuota: {
        usedToday: aiRes.usedToday,
        effectiveLimit: aiRes.effectiveLimit,
        remaining: aiRes.remaining,
      },
    });
  } catch (err) {
    const safeMsg = sanitizeAiErrorMessage(
      err instanceof Error ? err.message : 'IA indisponível no momento.'
    );
    return NextResponse.json({
      ok: true,
      evaluation: {
        ...deterministic,
        aiUsed: false,
        aiErrorNote: `${safeMsg} Exibindo parecer determinístico.`,
      },
    });
  }
}
