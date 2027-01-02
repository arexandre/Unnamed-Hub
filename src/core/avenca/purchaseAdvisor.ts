import {
  ACTIVES_COMPENDIUM,
  extractCanonicalActivesFromText,
  findActiveIngredient,
  type ActiveIngredientId,
} from './activesCompendium';
import {
  buildCanonicalInteractionPromptDirectives,
  evaluateActivesPair,
} from './interactionMatrix';
import type {
  AvencaMedication,
  AvencaProductFull,
  AvencaProfileState,
  SkinType,
} from './types';

export type CandidateTexture =
  | 'aquagel_serum'
  | 'gel'
  | 'locao'
  | 'creme_denso'
  | 'oleo';

export const CANDIDATE_TEXTURE_LABELS: Record<CandidateTexture, string> = {
  aquagel_serum: 'Aquagel / Sérum leve',
  gel: 'Gel',
  locao: 'Loção fluida',
  creme_denso: 'Creme denso / Bálsamo',
  oleo: 'Óleo facial',
};

export type PurchaseVerdict = 'approved' | 'caution' | 'avoid';

export interface CandidatePurchaseInput {
  name: string;
  brand?: string;
  texture: CandidateTexture;
  actives: string[];
  notes?: string;
}

export interface CabinetConflictItem {
  productId: string;
  productName: string;
  relation: 'conflict' | 'caution';
  headline: string;
  detail: string;
}

export interface QuarantineWarningItem {
  productId: string;
  productName: string;
  reason: string;
  sharedActives: string[];
}

export interface DeterministicPurchaseEvaluation {
  verdict: PurchaseVerdict;
  headline: string;
  summary: string;
  resolvedActiveIds: ActiveIngredientId[];
  cabinetConflicts: CabinetConflictItem[];
  quarantineWarnings: QuarantineWarningItem[];
  clinicalAlerts: string[];
  textureAdvice: string;
  suggestedTurn: 'Manhã (Araci)' | 'Noite (Jaci)' | 'Manhã e Noite';
  aiUsed: boolean;
  aiInsight: string | null;
  aiErrorNote: string | null;
}

const VERDICT_RANK: Record<PurchaseVerdict, number> = {
  approved: 0,
  caution: 1,
  avoid: 2,
};

function escalateVerdict(current: PurchaseVerdict, candidate: PurchaseVerdict): PurchaseVerdict {
  return VERDICT_RANK[candidate] > VERDICT_RANK[current] ? candidate : current;
}

function resolveTokensToActiveIds(tokens: readonly string[]): ActiveIngredientId[] {
  const seen = new Set<ActiveIngredientId>();
  for (const raw of tokens) {
    if (!raw) continue;
    const direct = findActiveIngredient(raw);
    if (direct) seen.add(direct.id);
    for (const item of extractCanonicalActivesFromText(raw)) {
      seen.add(item.id);
    }
  }
  return [...seen];
}

export function evaluateCandidateProduct(input: {
  candidate: CandidatePurchaseInput;
  profile: Pick<
    AvencaProfileState,
    'skinType' | 'suspectedConditions' | 'faceZones'
  >;
  products: AvencaProductFull[];
  medications?: AvencaMedication[];
}): DeterministicPurchaseEvaluation {
  const resolvedActiveIds = resolveTokensToActiveIds([
    ...input.candidate.actives,
    input.candidate.name,
    input.candidate.notes ?? '',
  ]);

  let verdict: PurchaseVerdict = 'approved';
  const clinicalAlerts: string[] = [];
  const cabinetConflicts: CabinetConflictItem[] = [];
  const quarantineWarnings: QuarantineWarningItem[] = [];

  const hasRosacea = input.profile.suspectedConditions.includes('rosacea');
  const hasPhotoMed = (input.medications ?? []).some(
    (m) => m.active && m.photosensitiveAlert
  );
  const chinSensitive =
    input.profile.faceZones.chin_jaw === 'shaved' ||
    input.profile.faceZones.chin_jaw === 'folliculitis' ||
    input.profile.faceZones.chin_jaw === 'irritated';

  // 1. Clinical profile checks
  if (resolvedActiveIds.includes('acido_glicolico') && hasRosacea) {
    verdict = escalateVerdict(verdict, 'avoid');
    clinicalAlerts.push(
      'Alerta Rosácea: Ácido Glicólico tem baixo peso molecular (76 g/mol), penetra rápido e pode disparar flushing vascular. Prefira Ácido Mandélico (152 g/mol) ou Azelaico.'
    );
  }

  if (resolvedActiveIds.includes('benzoila') && hasRosacea) {
    verdict = escalateVerdict(verdict, 'avoid');
    clinicalAlerts.push(
      'Alerta Rosácea: Peróxido de Benzoíla causa estresse oxidativo superficial e agrava eritema.'
    );
  }

  if (hasPhotoMed) {
    const photosensitiveIds = resolvedActiveIds.filter(
      (id) => ACTIVES_COMPENDIUM[id].photosensitive
    );
    if (photosensitiveIds.length > 0) {
      verdict = escalateVerdict(verdict, 'caution');
      clinicalAlerts.push(
        `Medicação fotossensibilizante ativa: ativos como ${photosensitiveIds
          .map((id) => ACTIVES_COMPENDIUM[id].name)
          .join(', ')} exigem cautela médica e FPS rigoroso.`
      );
    }
  }

  if (chinSensitive) {
    const irritatingIds = resolvedActiveIds.filter(
      (id) => ACTIVES_COMPENDIUM[id].intensityLevel >= 2 && id !== 'niacinamida'
    );
    if (irritatingIds.length > 0) {
      verdict = escalateVerdict(verdict, 'caution');
      clinicalAlerts.push(
        'Zonal Lock do Queixo: há sensibilidade ou pós-lâmina ativo no queixo; evite aplicar este produto na mandíbula nas primeiras 24h.'
      );
    }
  }

  // 2. Texture vs SkinType
  let textureAdvice = 'Textura compatível com o seu tipo de pele.';
  if (
    (input.profile.skinType === 'oleosa' || input.profile.skinType === 'mista') &&
    (input.candidate.texture === 'creme_denso' || input.candidate.texture === 'oleo')
  ) {
    verdict = escalateVerdict(verdict, 'caution');
    textureAdvice = `Atenção de textura: ${CANDIDATE_TEXTURE_LABELS[input.candidate.texture]} pode pesar na Zona T em pele ${input.profile.skinType}. Use apenas em áreas secas ou em quantidade mínima à noite.`;
  } else if (
    input.profile.skinType === 'seca' &&
    input.candidate.texture === 'gel'
  ) {
    textureAdvice =
      'Pele seca pode precisar de um creme com ceramidas por cima desta textura em gel para evitar repuxamento.';
  } else if (
    input.candidate.texture === 'aquagel_serum' ||
    input.candidate.texture === 'locao'
  ) {
    textureAdvice = `Textura ${CANDIDATE_TEXTURE_LABELS[input.candidate.texture]} tem excelente absorção para camadas.`;
  }

  // 3. Active Cabinet comparison
  const activeCabinet = input.products.filter(
    (p) => p.status !== 'archived' && !p.quarantined
  );
  for (const prod of activeCabinet) {
    const prodActives = resolveTokensToActiveIds([
      ...prod.keyActives,
      prod.activeIngredient,
      prod.name,
    ]);
    for (const candAct of resolvedActiveIds) {
      for (const prodAct of prodActives) {
        const pair = evaluateActivesPair(candAct, prodAct);
        if (pair.relation === 'conflict' || pair.relation === 'caution') {
          if (pair.relation === 'conflict') {
            verdict = escalateVerdict(verdict, 'caution');
          }
          if (!cabinetConflicts.some((c) => c.productId === prod.id && c.headline === pair.headline)) {
            cabinetConflicts.push({
              productId: prod.id,
              productName: prod.name,
              relation: pair.relation,
              headline: pair.headline,
              detail: pair.protocolAdvice,
            });
          }
        }
      }
    }
  }

  // 4. Quarantined / Incompatible items history
  const quarantinedItems = input.products.filter((p) => p.quarantined);
  for (const q of quarantinedItems) {
    const qActives = resolveTokensToActiveIds([
      ...q.keyActives,
      q.activeIngredient,
      q.name,
    ]);
    const overlap = resolvedActiveIds.filter((id) => qActives.includes(id));
    if (overlap.length > 0) {
      verdict = escalateVerdict(verdict, 'avoid');
      quarantineWarnings.push({
        productId: q.id,
        productName: q.name,
        reason: q.incompatibleReason || 'Marcado como incompatível anteriormente.',
        sharedActives: overlap.map((id) => ACTIVES_COMPENDIUM[id].name),
      });
    }
  }

  // Suggested turn
  const hasMorningOnly = resolvedActiveIds.some(
    (id) => id === 'vitamina_c' || id === 'filtros_uv' || id === 'cafeina'
  );
  const hasNightOnly = resolvedActiveIds.some(
    (id) =>
      id === 'retinol' ||
      id === 'acido_glicolico' ||
      id === 'acido_salicilico' ||
      id === 'acido_mandelico' ||
      id === 'acido_latico' ||
      id === 'benzoila'
  );
  const suggestedTurn: DeterministicPurchaseEvaluation['suggestedTurn'] =
    hasNightOnly && !hasMorningOnly
      ? 'Noite (Jaci)'
      : hasMorningOnly && !hasNightOnly
      ? 'Manhã (Araci)'
      : 'Manhã e Noite';

  const headline =
    verdict === 'avoid'
      ? 'Evitar Compra • Alerta Clínico ou Histórico Incompatível'
      : verdict === 'caution'
      ? 'Compra com Cautela • Exige Separação de Turnos'
      : 'Compra Compatível com sua Bancada e Pele';

  const summaryParts: string[] = [];
  if (quarantineWarnings.length > 0) {
    summaryParts.push(
      `Compartilha ativos com ${quarantineWarnings.length} item(ns) já movido(s) para Incompatíveis.`
    );
  }
  if (clinicalAlerts.length > 0) {
    summaryParts.push(clinicalAlerts[0]);
  }
  if (cabinetConflicts.length > 0) {
    summaryParts.push(
      `Exige cuidado ao combinar com ${cabinetConflicts.length} item(ns) ativos da bancada.`
    );
  }
  if (summaryParts.length === 0) {
    summaryParts.push(
      `Perfil alinhado com sua pele ${input.profile.skinType} e sem conflitos com itens em quarentena.`
    );
  }

  return {
    verdict,
    headline,
    summary: summaryParts.join(' '),
    resolvedActiveIds,
    cabinetConflicts,
    quarantineWarnings,
    clinicalAlerts,
    textureAdvice,
    suggestedTurn,
    aiUsed: false,
    aiInsight: null,
    aiErrorNote: null,
  };
}

export interface MissingActiveGap {
  activeId: ActiveIngredientId;
  activeName: string;
  priority: 'essential' | 'recommended';
  guardian: 'Araci' | 'Jaci';
  reason: string;
}

export function computeMissingActivesRadar(input: {
  products: AvencaProductFull[];
  skinType: SkinType;
  suspectedConditions: string[];
}): MissingActiveGap[] {
  const activeBench = input.products.filter(
    (p) => p.status !== 'archived' && !p.quarantined
  );
  const ownedActives = new Set<ActiveIngredientId>();
  let hasSunscreen = false;
  let hasCleanser = false;

  for (const prod of activeBench) {
    if (prod.category === 'protetor') hasSunscreen = true;
    if (prod.category === 'limpeza') hasCleanser = true;
    for (const id of resolveTokensToActiveIds([
      ...prod.keyActives,
      prod.activeIngredient,
      prod.name,
    ])) {
      ownedActives.add(id);
    }
  }

  const gaps: MissingActiveGap[] = [];
  const hasRosacea = input.suspectedConditions.includes('rosacea');

  if (!hasSunscreen && !ownedActives.has('filtros_uv')) {
    gaps.push({
      activeId: 'filtros_uv',
      activeName: ACTIVES_COMPENDIUM.filtros_uv.name,
      priority: 'essential',
      guardian: 'Araci',
      reason: 'Base diurna obrigatória para preservar colágeno e proteger tratamentos noturnos.',
    });
  }

  const hasBarrierRepair =
    ownedActives.has('ceramidas') ||
    ownedActives.has('pantenol') ||
    ownedActives.has('centella_asiatica');
  if (!hasBarrierRepair) {
    gaps.push({
      activeId: 'ceramidas',
      activeName: 'Ceramidas / Pantenol',
      priority: 'essential',
      guardian: 'Jaci',
      reason: hasCleanser
        ? 'Você já limpa a pele, mas não há reparador lipídico para noites de descanso e Modo SOS.'
        : 'Falta um reparador de barreira para selar hidratação após banho quente ou lâmina.',
    });
  }

  if (!ownedActives.has('vitamina_c') && !ownedActives.has('niacinamida')) {
    gaps.push({
      activeId: hasRosacea ? 'niacinamida' : 'vitamina_c',
      activeName: hasRosacea ? ACTIVES_COMPENDIUM.niacinamida.name : ACTIVES_COMPENDIUM.vitamina_c.name,
      priority: 'recommended',
      guardian: 'Araci',
      reason: hasRosacea
        ? 'Niacinamida fortalece microvasos e controla brilho com menor risco de pinicação que ácidos.'
        : 'Antioxidante diurno amplia a proteção do filtro solar contra radicais livres.',
    });
  }

  const hasRenewer =
    ownedActives.has('retinol') ||
    ownedActives.has('acido_mandelico') ||
    ownedActives.has('acido_azelaico') ||
    ownedActives.has('acido_salicilico') ||
    ownedActives.has('acido_glicolico');

  if (!hasRenewer) {
    const suggestedId: ActiveIngredientId = hasRosacea
      ? 'acido_azelaico'
      : input.skinType === 'oleosa' || input.skinType === 'mista'
      ? 'acido_mandelico'
      : 'retinol';
    gaps.push({
      activeId: suggestedId,
      activeName: ACTIVES_COMPENDIUM[suggestedId].name,
      priority: 'recommended',
      guardian: 'Jaci',
      reason: hasRosacea
        ? 'Ácido Azelaico renova e acalma eritema sem afinar a barreira como o Glicólico.'
        : 'Um renovador noturno suave ajuda na textura e uniformidade em ciclos alternados.',
    });
  }

  return gaps;
}

export interface GeminiPurchaseAdvisorPayload {
  verdict?: unknown;
  insight?: unknown;
}

/**
 * Grounding guard: AI can NEVER delete local cabinetConflicts/quarantineWarnings
 * and can NEVER downgrade a deterministic 'caution' or 'avoid' to 'approved'.
 */
export function applyGeminiPurchaseGrounding(
  deterministic: DeterministicPurchaseEvaluation,
  rawAi: GeminiPurchaseAdvisorPayload | null | undefined
): DeterministicPurchaseEvaluation {
  if (!rawAi) return deterministic;

  const rawVerdict =
    rawAi.verdict === 'approved' || rawAi.verdict === 'caution' || rawAi.verdict === 'avoid'
      ? rawAi.verdict
      : deterministic.verdict;

  // Never allow downgrade from caution/avoid to approved, or from avoid to caution
  const guardedVerdict = escalateVerdict(deterministic.verdict, rawVerdict);
  const insight =
    typeof rawAi.insight === 'string' && rawAi.insight.trim()
      ? rawAi.insight.trim().slice(0, 900)
      : null;

  const headline =
    guardedVerdict === 'avoid'
      ? 'Evitar Compra • Alerta Clínico ou Histórico Incompatível'
      : guardedVerdict === 'caution'
      ? 'Compra com Cautela • Exige Separação de Turnos'
      : 'Compra Compatível com sua Bancada e Pele';

  return {
    ...deterministic,
    verdict: guardedVerdict,
    headline,
    // Always preserve deterministic conflicts & quarantine warnings intact
    cabinetConflicts: [...deterministic.cabinetConflicts],
    quarantineWarnings: [...deterministic.quarantineWarnings],
    clinicalAlerts: [...deterministic.clinicalAlerts],
    aiUsed: Boolean(insight),
    aiInsight: insight,
  };
}

export function buildPurchaseAdvisorPrompt(input: {
  candidate: CandidatePurchaseInput;
  deterministic: DeterministicPurchaseEvaluation;
  profile: Pick<AvencaProfileState, 'skinType' | 'suspectedConditions'>;
  cabinetNames: string[];
}): { systemInstruction: string; prompt: string } {
  const systemInstruction = [
    'Você é a consultora farmacológica da Avenca (Araci & Jaci). Responda sempre em português do Brasil, de forma objetiva, acolhedora e baseada em fisiologia cutânea.',
    buildCanonicalInteractionPromptDirectives(),
    'Responda EXCLUSIVAMENTE em JSON válido com o formato {"verdict":"approved|caution|avoid","insight":"texto curto até 4 frases"}.',
  ].join('\n\n');

  const prompt = JSON.stringify({
    candidate: {
      name: input.candidate.name,
      texture: CANDIDATE_TEXTURE_LABELS[input.candidate.texture],
      actives: input.deterministic.resolvedActiveIds.map(
        (id) => ACTIVES_COMPENDIUM[id].name
      ),
    },
    userProfile: {
      skinType: input.profile.skinType,
      suspectedConditions: input.profile.suspectedConditions,
    },
    deterministicVerdict: input.deterministic.verdict,
    localCabinetConflicts: input.deterministic.cabinetConflicts.map((c) => c.headline),
    localQuarantineWarnings: input.deterministic.quarantineWarnings.map((q) => q.productName),
    activeCabinetProducts: input.cabinetNames.slice(0, 12),
  });

  return { systemInstruction, prompt };
}
