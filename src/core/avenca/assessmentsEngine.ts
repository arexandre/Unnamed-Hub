import { buildCanonicalInteractionPromptDirectives } from './interactionMatrix';
import type {
  AssessmentKind,
  AvencaAssessment,
  AvencaProductFull,
  AvencaProfileState,
  AvencaSosCrisis,
  GuardianAssessmentReport,
} from './types';

export interface PendingFormItem {
  kind: 'master_anamnesis' | 'weekly' | 'cycle_28d' | 'monthly_dossier';
  title: string;
  reason: string;
  daysOverdue: number;
}

function diffDays(fromIso: string | null | undefined, toIso: string): number | null {
  if (!fromIso) return null;
  const fromDate = fromIso.slice(0, 10);
  const toDate = toIso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    return null;
  }
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

function latestAssessmentOf(
  assessments: readonly AvencaAssessment[],
  kinds: readonly AssessmentKind[]
): AvencaAssessment | null {
  const set = new Set<AssessmentKind>(kinds);
  const matches = assessments
    .filter((a) => set.has(a.kind))
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return matches[0] ?? null;
}

export function computePendingForms(
  profile: Pick<AvencaProfileState, 'menstruates' | 'masterAnamnesis'>,
  assessments: readonly AvencaAssessment[],
  todaySp: string
): PendingFormItem[] {
  const pending: PendingFormItem[] = [];

  // 1. Master Anamnesis: pending if never answered or > 365 days
  const latestMaster = latestAssessmentOf(assessments, ['master_anamnesis']);
  const hasProfileMaster =
    profile.masterAnamnesis && Object.keys(profile.masterAnamnesis).length > 0;
  if (!latestMaster && !hasProfileMaster) {
    pending.push({
      kind: 'master_anamnesis',
      title: 'Anamnese Mestra (17 passos)',
      reason: 'Mapeamento inicial completo da sua biologia cutânea e rotina.',
      daysOverdue: 0,
    });
  } else if (latestMaster) {
    const daysSinceMaster = diffDays(latestMaster.submittedAt, todaySp);
    if (daysSinceMaster !== null && daysSinceMaster >= 365) {
      pending.push({
        kind: 'master_anamnesis',
        title: 'Revisão Anual da Anamnese Mestra',
        reason: `Última resposta há ${daysSinceMaster} dias — hora de atualizar o perfil base.`,
        daysOverdue: daysSinceMaster - 365,
      });
    }
  }

  // 2. Monthly Dossier (30d)
  const latestMonthly = latestAssessmentOf(assessments, ['monthly_dossier']);
  const daysSinceMonthly = latestMonthly ? diffDays(latestMonthly.submittedAt, todaySp) : null;
  if (daysSinceMonthly === null || daysSinceMonthly >= 30) {
    pending.push({
      kind: 'monthly_dossier',
      title: 'Dossiê Mensal & Pacto de Cultivo',
      reason:
        daysSinceMonthly === null
          ? 'Consolidação mensal de textura, adesão e metas com Araci & Jaci.'
          : `Último dossiê há ${daysSinceMonthly} dias.`,
      daysOverdue: daysSinceMonthly === null ? 0 : daysSinceMonthly - 30,
    });
  }

  // 3. Weekly Review (7d) — waived if monthly_dossier was submitted in the last 7 days
  const monthlyCoversWeek = daysSinceMonthly !== null && daysSinceMonthly < 7;
  if (!monthlyCoversWeek) {
    const latestWeekly = latestAssessmentOf(assessments, ['weekly']);
    const daysSinceWeekly = latestWeekly ? diffDays(latestWeekly.submittedAt, todaySp) : null;
    if (daysSinceWeekly === null || daysSinceWeekly >= 7) {
      pending.push({
        kind: 'weekly',
        title: 'Revisão Semanal (7 dias)',
        reason:
          daysSinceWeekly === null
            ? 'Check-up semanal rápido de tolerância a ativos e conforto.'
            : `Última revisão semanal há ${daysSinceWeekly} dias.`,
        daysOverdue: daysSinceWeekly === null ? 0 : daysSinceWeekly - 7,
      });
    }
  }

  // 4. Cycle 28d — ONLY if profile.menstruates === true
  if (profile.menstruates === true) {
    const latestCycle = latestAssessmentOf(assessments, ['cycle_28d', 'cycle_14d']);
    if (!latestCycle) {
      pending.push({
        kind: 'cycle_28d',
        title: 'Acompanhamento de Ciclo (28d)',
        reason: 'Correlaciona fases hormonais com oleosidade e sensibilidade.',
        daysOverdue: 0,
      });
    } else {
      const daysSinceCycle = diffDays(latestCycle.submittedAt, todaySp);
      const threshold = latestCycle.kind === 'cycle_14d' ? 14 : 21;
      if (daysSinceCycle !== null && daysSinceCycle >= threshold) {
        pending.push({
          kind: 'cycle_28d',
          title: 'Revisão do Ciclo Hormonal (28d)',
          reason: `Último registro há ${daysSinceCycle} dias (janela de ${threshold}d).`,
          daysOverdue: daysSinceCycle - threshold,
        });
      }
    }
  }

  return pending;
}

export interface WellnessMissionEvaluation {
  missionKey: 'mission-sleep' | 'mission-water' | 'mission-spf' | 'mission-routine';
  title: string;
  points: number;
  icon: 'sun' | 'droplets' | 'moon';
  completed: boolean;
}

export function evaluateWellnessMissions(input: {
  sleepHours?: number | null;
  waterLiters?: number | null;
  spfCountToday?: number;
  routineDoneToday?: boolean;
}): WellnessMissionEvaluation[] {
  const sleepOk = typeof input.sleepHours === 'number' && input.sleepHours >= 7;
  const waterOk = typeof input.waterLiters === 'number' && input.waterLiters >= 2;
  const spfOk = (input.spfCountToday ?? 0) >= 1;
  const routineOk = Boolean(input.routineDoneToday);

  return [
    {
      missionKey: 'mission-routine',
      title: 'Concluir um turno no Lavabo',
      points: 10,
      icon: 'sun',
      completed: routineOk,
    },
    {
      missionKey: 'mission-spf',
      title: 'Registrar proteção solar (FPS)',
      points: 10,
      icon: 'sun',
      completed: spfOk,
    },
    {
      missionKey: 'mission-sleep',
      title: 'Sono reparador (>= 7h)',
      points: 10,
      icon: 'moon',
      completed: sleepOk,
    },
    {
      missionKey: 'mission-water',
      title: 'Hidratação interna (>= 2L água)',
      points: 10,
      icon: 'droplets',
      completed: waterOk,
    },
  ];
}

export function generateGuardianAssessmentReport(input: {
  kind: AssessmentKind;
  profile: Pick<
    AvencaProfileState,
    'skinType' | 'hotShowerSensitivity' | 'suspectedConditions' | 'menstruates' | 'cyclePhase'
  >;
  products: AvencaProductFull[];
  activeSosCrisis?: AvencaSosCrisis | null;
  metrics?: Record<string, unknown>;
}): GuardianAssessmentReport {
  const activeProducts = input.products.filter((p) => p.status !== 'archived' && !p.quarantined);
  const level3Count = activeProducts.filter((p) => p.intensityLevel === 3).length;
  const hasRosacea = input.profile.suspectedConditions.includes('rosacea');
  const hasSunscreen = activeProducts.some((p) => p.category === 'protetor');

  const diagParts: string[] = [
    `Pele ${input.profile.skinType} com sensibilidade térmica ${input.profile.hotShowerSensitivity}.`,
  ];
  if (input.activeSosCrisis?.isActive) {
    diagParts.push(
      `Modo SOS ativo (${input.activeSosCrisis.reason}): prioridade total em regeneração com Nível 1.`
    );
  } else if (hasRosacea) {
    diagParts.push(
      'Sinalização vascular/rosácea exige controle de calor, água morna e ativos calmantes.'
    );
  } else {
    diagParts.push('Barreira apta para cadência equilibrada entre Araci (dia) e Jaci (noite).');
  }
  if (input.profile.menstruates) {
    diagParts.push(`Fase atual informada: ${input.profile.cyclePhase}.`);
  }

  const planoAcao7Dias: string[] = [];
  if (!hasSunscreen) {
    planoAcao7Dias.push('Araci: incluir protetor solar FPS 50+ todas as manhãs.');
  } else {
    planoAcao7Dias.push('Araci: manter aplicação matinal de FPS e pelo menos 1 reforço ao meio-dia.');
  }
  if (level3Count > 0) {
    planoAcao7Dias.push(
      `Jaci: intercalar os ${level3Count} ativo(s) Nível 3 com noites de descanso usando Ceramidas/Pantenol.`
    );
  } else {
    planoAcao7Dias.push('Jaci: sustentar limpeza gentil e hidratação reparadora noturna.');
  }
  if (input.profile.hotShowerSensitivity === 'alta' || input.profile.hotShowerSensitivity === 'critica') {
    planoAcao7Dias.push('Lavabo: enxaguar o rosto na pia com água fria ou morna fora do jato quente.');
  } else {
    planoAcao7Dias.push('Lavabo: registrar Pulso Rápido nos dias de mudança brusca de clima.');
  }

  const alertasQuimicos: string[] = [];
  if (level3Count >= 2) {
    alertasQuimicos.push(
      `Há ${level3Count} itens Nível 3 na bancada: nunca sobreponha Retinol e Ácidos Esfoliantes no mesmo turno.`
    );
  }
  if (hasRosacea) {
    alertasQuimicos.push(
      'Com rosácea sinalizada, evite Ácido Glicólico e vapor quente; prefira Azelaico, Mandélico ou Centella Asiática.'
    );
  }
  if (alertasQuimicos.length === 0) {
    alertasQuimicos.push('Nenhum conflito químico crítico ativo na sua rotina atual.');
  }

  return {
    diagnosticoBarreira: diagParts.join(' '),
    planoAcao7Dias,
    alertasQuimicos,
    aiUsed: false,
  };
}

export function buildGuardianAssessmentPrompt(input: {
  kind: AssessmentKind;
  profile: AvencaProfileState;
  deterministic: GuardianAssessmentReport;
  metrics: Record<string, unknown>;
  activeProductNames: string[];
}): { systemInstruction: string; prompt: string } {
  const cycleRule = input.profile.menstruates
    ? 'A usuária acompanha ciclo menstrual; considere isso apenas se relevante.'
    : 'REGRA RIGIDA: este perfil NAO menstrua (menstruates=false). NUNCA mencione ciclo menstrual, TPM ou fases menstruais.';

  const systemInstruction = [
    'Você é a dupla clínica Araci (manhã) & Jaci (noite) da Avenca. Responda em português do Brasil, de forma objetiva e acolhedora.',
    cycleRule,
    buildCanonicalInteractionPromptDirectives(),
    'Responda EXCLUSIVAMENTE em JSON válido: {"diagnosticoBarreira":"string","planoAcao7Dias":["item1","item2","item3"],"alertasQuimicos":["alerta1"]}.',
  ].join('\n\n');

  const prompt = JSON.stringify({
    assessmentKind: input.kind,
    skinType: input.profile.skinType,
    hotShowerSensitivity: input.profile.hotShowerSensitivity,
    suspectedConditions: input.profile.suspectedConditions,
    metrics: input.metrics,
    activeProductNames: input.activeProductNames.slice(0, 12),
    baselineDeterministic: input.deterministic,
  });

  return { systemInstruction, prompt };
}
