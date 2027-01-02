import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  buildGuardianAssessmentPrompt,
  computePendingForms,
  generateGuardianAssessmentReport,
} from '@/core/avenca/assessmentsEngine';
import { getSaoPauloTodayDate } from '@/core/avenca/clinicalTriage';
import {
  ensureAvencaProfile,
  loadActiveSosCrisis,
  loadUserAssessments,
  loadUserProductsFull,
} from '@/core/avenca/d1Store';
import { runAvencaGeminiCall } from '@/core/avenca/hubAdapter';
import type { AssessmentKind, GuardianAssessmentReport } from '@/core/avenca/types';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_KINDS = new Set<AssessmentKind>([
  'master_anamnesis',
  'weekly',
  'cycle_14d',
  'cycle_28d',
  'monthly_dossier',
]);

function parseReportJson(rawText: string): Partial<GuardianAssessmentReport> | null {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  const first = candidate.indexOf('{');
  const last = candidate.lastIndexOf('}');
  const slice = first >= 0 && last > first ? candidate.slice(first, last + 1) : candidate;
  try {
    const parsed = JSON.parse(slice);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Partial<GuardianAssessmentReport>;
    }
  } catch {
    return null;
  }
  return null;
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const [profile, assessments] = await Promise.all([
    ensureAvencaProfile(auth.db, auth.user.id),
    loadUserAssessments(auth.db, auth.user.id),
  ]);

  const todaySp = getSaoPauloTodayDate();
  const pendingForms = computePendingForms(profile, assessments, todaySp);

  return NextResponse.json({ ok: true, assessments, pendingForms });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    kind?: unknown;
    title?: unknown;
    summary?: unknown;
    metrics?: unknown;
    acceptedCultivationPact?: unknown;
    useAi?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const kind: AssessmentKind =
    typeof body.kind === 'string' && VALID_KINDS.has(body.kind as AssessmentKind)
      ? (body.kind as AssessmentKind)
      : 'weekly';

  const [profile, products, activeSosCrisis] = await Promise.all([
    ensureAvencaProfile(auth.db, auth.user.id),
    loadUserProductsFull(auth.db, auth.user.id),
    loadActiveSosCrisis(auth.db, auth.user.id),
  ]);

  if ((kind === 'cycle_28d' || kind === 'cycle_14d') && !profile.menstruates) {
    return NextResponse.json(
      { ok: false, error: 'Acompanhamento de ciclo disponível apenas quando menstruação está ativa no perfil.' },
      { status: 400 }
    );
  }

  const acceptedCultivationPact = body.acceptedCultivationPact === true;
  if (kind === 'monthly_dossier' && !acceptedCultivationPact) {
    return NextResponse.json(
      { ok: false, error: 'Aceite o Pacto de Cultivo para concluir o Dossiê Mensal.' },
      { status: 400 }
    );
  }

  const metrics =
    body.metrics && typeof body.metrics === 'object' && !Array.isArray(body.metrics)
      ? (body.metrics as Record<string, unknown>)
      : {};

  const defaultTitles: Record<AssessmentKind, string> = {
    master_anamnesis: 'Anamnese Mestra (17 Passos)',
    weekly: 'Revisão Semanal (7 Dias)',
    cycle_14d: 'Acompanhamento de Ciclo (14d)',
    cycle_28d: 'Acompanhamento de Ciclo (28d)',
    monthly_dossier: 'Dossiê Mensal & Pacto de Cultivo',
  };

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : defaultTitles[kind];
  const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 400) : '';

  const deterministicReport = generateGuardianAssessmentReport({
    kind,
    profile,
    products,
    activeSosCrisis,
    metrics,
  });

  let finalReport: GuardianAssessmentReport = deterministicReport;

  if (body.useAi !== false) {
    try {
      const activeNames = products
        .filter((p) => p.status !== 'archived' && !p.quarantined)
        .map((p) => p.name);
      const { systemInstruction, prompt } = buildGuardianAssessmentPrompt({
        kind,
        profile,
        deterministic: deterministicReport,
        metrics,
        activeProductNames: activeNames,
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
      const parsed = parseReportJson(aiRes.text);
      if (parsed && typeof parsed.diagnosticoBarreira === 'string' && parsed.diagnosticoBarreira.trim()) {
        const cleanDiag = !profile.menstruates
          ? parsed.diagnosticoBarreira.replace(/menstru\w*|tpm|l[úu]tea/gi, 'variação hormonal')
          : parsed.diagnosticoBarreira;
        const cleanPlan = Array.isArray(parsed.planoAcao7Dias)
          ? parsed.planoAcao7Dias
              .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
              .slice(0, 5)
          : deterministicReport.planoAcao7Dias;
        const cleanAlerts = Array.isArray(parsed.alertasQuimicos)
          ? parsed.alertasQuimicos
              .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
              .slice(0, 5)
          : deterministicReport.alertasQuimicos;

        finalReport = {
          diagnosticoBarreira: cleanDiag.trim().slice(0, 600),
          planoAcao7Dias: cleanPlan.length ? cleanPlan : deterministicReport.planoAcao7Dias,
          alertasQuimicos: cleanAlerts.length ? cleanAlerts : deterministicReport.alertasQuimicos,
          aiUsed: true,
        };
      }
    } catch {
      // Fallback determinístico já pronto
    }
  }

  const nowIso = new Date().toISOString();
  const submittedAt = getSaoPauloTodayDate();
  const id = createId('avass');

  await auth.db
    .prepare(
      `INSERT INTO avenca_assessments
         (id, user_id, kind, title, summary, metrics_json, guardian_report_json, accepted_cultivation_pact, submitted_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      kind,
      title,
      summary || finalReport.diagnosticoBarreira.slice(0, 180),
      JSON.stringify(metrics),
      JSON.stringify(finalReport),
      acceptedCultivationPact ? 1 : 0,
      submittedAt,
      nowIso
    )
    .run();

  if (kind === 'master_anamnesis') {
    await auth.db
      .prepare(
        `UPDATE avenca_profiles
            SET master_anamnesis_json = ?, updated_at = ?
          WHERE user_id = ?`
      )
      .bind(JSON.stringify(metrics), nowIso, auth.user.id)
      .run();
  }

  const assessments = await loadUserAssessments(auth.db, auth.user.id);
  const pendingForms = computePendingForms(
    {
      ...profile,
      masterAnamnesis: kind === 'master_anamnesis' ? metrics : profile.masterAnamnesis,
    },
    assessments,
    submittedAt
  );

  return NextResponse.json(
    {
      ok: true,
      assessment: assessments.find((a) => a.id === id) ?? null,
      guardianReport: finalReport,
      pendingForms,
    },
    { status: 201 }
  );
}
