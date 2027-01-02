import {
  ACTIVES_COMPENDIUM,
  extractCanonicalActivesFromText,
  findActiveIngredient,
  type ActiveIngredientData,
  type ActiveIngredientId,
} from './activesCompendium';

export type ChemicalInteractionRelation = 'synergy' | 'conflict' | 'caution' | 'neutral';

export interface ActivesPairEvaluation {
  relation: ChemicalInteractionRelation;
  status: ChemicalInteractionRelation;
  activeA: ActiveIngredientData | null;
  activeB: ActiveIngredientData | null;
  summary: string;
  reason: string;
  headline: string;
  biologicalExplanation: string;
  protocolAdvice: string;
}

const RETINOID_IDS = new Set<ActiveIngredientId>(['retinol']);

const EXFOLIATING_ACID_IDS = new Set<ActiveIngredientId>([
  'acido_glicolico',
  'acido_salicilico',
  'acido_mandelico',
  'acido_latico',
]);

const BARRIER_SOOTHING_IDS = new Set<ActiveIngredientId>([
  'ceramidas',
  'pantenol',
  'centella_asiatica',
  'acido_hialuronico',
]);

function resolveActive(
  input: ActiveIngredientId | ActiveIngredientData | string
): ActiveIngredientData | null {
  if (!input) return null;
  if (typeof input === 'object' && 'id' in input) {
    return input;
  }
  if (typeof input === 'string') {
    if (input in ACTIVES_COMPENDIUM) {
      return ACTIVES_COMPENDIUM[input as ActiveIngredientId];
    }
    return findActiveIngredient(input);
  }
  return null;
}

function buildResult(
  relation: ChemicalInteractionRelation,
  activeA: ActiveIngredientData | null,
  activeB: ActiveIngredientData | null,
  headline: string,
  biologicalExplanation: string,
  protocolAdvice: string
): ActivesPairEvaluation {
  return {
    relation,
    status: relation,
    activeA,
    activeB,
    summary: headline,
    reason: biologicalExplanation,
    headline,
    biologicalExplanation,
    protocolAdvice,
  };
}

export function evaluateActivesPair(
  rawA: ActiveIngredientId | ActiveIngredientData | string,
  rawB: ActiveIngredientId | ActiveIngredientData | string
): ActivesPairEvaluation {
  const a = resolveActive(rawA);
  const b = resolveActive(rawB);

  if (!a || !b) {
    return buildResult(
      'neutral',
      a,
      b,
      'Combinação Neutra • Sem Conflito Catalogado',
      'Não há incompatibilidade química direta registrada entre estes componentes em formulações padrão.',
      'Aplique do veículo mais leve (sérum/aquoso) para o mais denso (creme/FPS).'
    );
  }

  const idA = a.id;
  const idB = b.id;

  if (idA === idB) {
    const isPotent =
      RETINOID_IDS.has(idA) ||
      EXFOLIATING_ACID_IDS.has(idA) ||
      idA === 'vitamina_c' ||
      idA === 'benzoila';
    if (isPotent) {
      return buildResult(
        'conflict',
        a,
        b,
        `Redundância Químico-Biológica (${a.name})`,
        `Empilhar dois produtos concentrados de ${a.name} no mesmo turno dobra a carga irritativa sem aumentar a eficácia biológica.`,
        'Utilize apenas um frasco com este princípio ativo por rotina.'
      );
    }
    return buildResult(
      'neutral',
      a,
      b,
      `Reforço Compatível (${a.name})`,
      `${a.name} é biocompatível e pode coexistir em mais de uma etapa sem risco de sobrecarga.`,
      'Uso seguro em camadas.'
    );
  }

  const hasPair = (x: ActiveIngredientId, y: ActiveIngredientId) =>
    (idA === x && idB === y) || (idA === y && idB === x);
  const oneIs = (set: Set<ActiveIngredientId>) => set.has(idA) || set.has(idB);
  const bothIn = (set: Set<ActiveIngredientId>) => set.has(idA) && set.has(idB);
  const isRetinoidAndAcid =
    (RETINOID_IDS.has(idA) && EXFOLIATING_ACID_IDS.has(idB)) ||
    (RETINOID_IDS.has(idB) && EXFOLIATING_ACID_IDS.has(idA));

  // 1. STRICT CONFLICTS
  if (isRetinoidAndAcid) {
    return buildResult(
      'conflict',
      a,
      b,
      `Conflito Químico: ${a.name} + ${b.name} no Mesmo Turno`,
      'Sobrepor retinoides e hidroxiácidos (AHA/BHA) na mesma rotina desregula o pH de conversão do retinol e dissolve lipídios intercelulares, causando irritação e quebra da barreira.',
      'Alterne em noites separadas (Skin Cycling) e reserve noites de descanso com Ceramidas/Pantenol.'
    );
  }

  if (
    (idA === 'benzoila' && (RETINOID_IDS.has(idB) || EXFOLIATING_ACID_IDS.has(idB) || idB === 'vitamina_c')) ||
    (idB === 'benzoila' && (RETINOID_IDS.has(idA) || EXFOLIATING_ACID_IDS.has(idA) || idA === 'vitamina_c'))
  ) {
    return buildResult(
      'conflict',
      a,
      b,
      `Incompatibilidade Oxidativa: ${a.name} + ${b.name}`,
      'O Peróxido de Benzoíla oxida diretamente Vitamina C e Retinoides na superfície da pele, além de somar irritação severa quando combinado a ácidos esfoliantes.',
      'Nunca aplique no mesmo turno. Se usar Benzoíla pontual ou sabonete, mantenha distância de retinoides, vitamina C e AHAs/BHAs.'
    );
  }

  if (bothIn(EXFOLIATING_ACID_IDS)) {
    return buildResult(
      'conflict',
      a,
      b,
      `Excesso de Esfoliação Química: ${a.name} + ${b.name}`,
      'Empilhar dois ácidos esfoliantes (AHA/BHA) derruba o pH superficial do estrato córneo e remove corneócitos em excesso, gerando ardência e efeito rebote.',
      'Alterne os ácidos em noites distintas e finalize com creme reparador de barreira.'
    );
  }

  if (
    (RETINOID_IDS.has(idA) && idB === 'vitamina_c') ||
    (RETINOID_IDS.has(idB) && idA === 'vitamina_c')
  ) {
    return buildResult(
      'conflict',
      a,
      b,
      `Incompatibilidade de pH e Turno: ${a.name} + ${b.name}`,
      'A Vitamina C pura opera em pH ácido (< 3,5) pela manhã, enquanto o Retinol exige pH neutro (~5,5–6,0) e uso noturno. Juntos geram choque de pH e perda de estabilidade.',
      'Separe por guardiã: Vitamina C pela manhã com Araci e Retinol à noite com Jaci.'
    );
  }

  if (
    (EXFOLIATING_ACID_IDS.has(idA) && idB === 'vitamina_c') ||
    (EXFOLIATING_ACID_IDS.has(idB) && idA === 'vitamina_c')
  ) {
    return buildResult(
      'conflict',
      a,
      b,
      `Soma de Acidez Livre: ${a.name} + ${b.name}`,
      'Combinar Ácido L-Ascórbico (pH ~3,2) com hidroxiácidos esfoliantes (pH ~3,5) no mesmo turno sobrecarrega os nociceptores da epiderme e eleva o eritema.',
      'Use a Vitamina C pela manhã antes do FPS 50 e deixe o ácido esfoliante para a noite.'
    );
  }

  // 2. CAUTION
  if (
    (idA === 'peptideos_matrixyl' &&
      (EXFOLIATING_ACID_IDS.has(idB) || idB === 'vitamina_c')) ||
    (idB === 'peptideos_matrixyl' &&
      (EXFOLIATING_ACID_IDS.has(idA) || idA === 'vitamina_c'))
  ) {
    return buildResult(
      'caution',
      a,
      b,
      'Cautela de pH: Peptídeos Matrixyl + Meio Ácido (< 3,5)',
      'O pH muito baixo (< 3,5) de ácidos livres pode hidrolisar ligações peptídicas sensíveis, reduzindo a sinalização pró-colágeno dos peptídeos.',
      'Separe em turnos diferentes ou use os Peptídeos nas noites sem ácidos fortes.'
    );
  }

  if (
    (idA === 'acido_azelaico' &&
      (RETINOID_IDS.has(idB) || EXFOLIATING_ACID_IDS.has(idB) || idB === 'benzoila')) ||
    (idB === 'acido_azelaico' &&
      (RETINOID_IDS.has(idA) || EXFOLIATING_ACID_IDS.has(idA) || idA === 'benzoila'))
  ) {
    return buildResult(
      'caution',
      a,
      b,
      `Cautela em Peles Sensíveis: ${a.name} + ${b.name}`,
      'Somar Ácido Azelaico com retinoides, AHAs/BHAs ou benzoíla na mesma aplicação pode provocar pinicação intensa em barreiras com Rosácea.',
      'Prefira Ácido Azelaico pela manhã e o renovador noturno em turnos separados.'
    );
  }

  if (hasPair('niacinamida', 'vitamina_c')) {
    return buildResult(
      'caution',
      a,
      b,
      'Cautela Vascular: Niacinamida + Vitamina C Pura',
      'Embora estáveis em fórmulas modernas, o pH ácido da Vitamina C pura pode gerar rubor passageiro (niacin flush) em peles com tendência à Rosácea.',
      'Aguarde 60 segundos entre as camadas ou use Vitamina C pela manhã e Niacinamida à noite.'
    );
  }

  // 3. SYNERGIES
  if (hasPair('vitamina_c', 'filtros_uv')) {
    return buildResult(
      'synergy',
      a,
      b,
      'Sinergia Padrão-Ouro Matinal: Vitamina C + Filtros UV',
      'Nenhum filtro bloqueia 100% dos fótons UVA; a Vitamina C por baixo neutraliza radicais livres residuais e amplia a fotoproteção biológica.',
      'Aplique a Vitamina C na pele limpa, aguarde absorção e sele com FPS 50+.'
    );
  }

  if (hasPair('pantenol', 'centella_asiatica')) {
    return buildResult(
      'synergy',
      a,
      b,
      'Sinergia SOS & Pós-Lâmina: Pantenol + Centella Asiática',
      'O D-Pantenol acelera a epitelização das microfissuras enquanto a Centella desliga citocinas inflamatórias e o ardor neurovascular.',
      'Dupla principal para o queixo pós-lâmina e durante crises SOS.'
    );
  }

  if (hasPair('peptideos_matrixyl', 'acido_hialuronico')) {
    return buildResult(
      'synergy',
      a,
      b,
      'Sinergia Pró-Colágeno: Peptídeos Matrixyl + Ácido Hialurônico',
      'O Ácido Hialurônico cria a matriz hidratada ideal para difusão dos peptídeos sinalizadores sem irritar a epiderme.',
      'Uso seguro diurno e noturno para firmeza e turgor.'
    );
  }

  if (
    (oneIs(RETINOID_IDS) ||
      oneIs(EXFOLIATING_ACID_IDS) ||
      idA === 'niacinamida' ||
      idB === 'niacinamida' ||
      idA === 'acido_azelaico' ||
      idB === 'acido_azelaico' ||
      idA === 'benzoila' ||
      idB === 'benzoila') &&
    oneIs(BARRIER_SOOTHING_IDS)
  ) {
    return buildResult(
      'synergy',
      a,
      b,
      `Sinergia de Amortecimento de Barreira: ${a.name} + ${b.name}`,
      'Combinar um ativo de tratamento a um agente reparador de barreira reduz a perda transepidérmica de água (TEWL) e amortece a irritação.',
      'Respeite o tempo de absorção do ativo principal e sele com o agente de barreira.'
    );
  }

  if (bothIn(BARRIER_SOOTHING_IDS)) {
    return buildResult(
      'synergy',
      a,
      b,
      `Sinergia Biomimética de Hidratação: ${a.name} + ${b.name}`,
      'Une atração de água (umectância) e reposição do cimento lipídico intercelular, acelerando o reparo do manto hidrolipídico.',
      'Livre para manhã, noite, pós-lâmina e Modo SOS.'
    );
  }

  if (hasPair('cafeina', 'vitamina_c') || hasPair('cafeina', 'peptideos_matrixyl')) {
    return buildResult(
      'synergy',
      a,
      b,
      `Sinergia Matinal Anti-Fadiga: ${a.name} + ${b.name}`,
      'Associa drenagem vascular e ação antioxidante para luminosidade e redução de edema matinal.',
      'Excelente combinação na rotina diurna da Araci.'
    );
  }

  // 4. NEUTRAL
  return buildResult(
    'neutral',
    a,
    b,
    `Compatíveis na Rotina: ${a.name} + ${b.name}`,
    'Atuam por vias fisiológicas complementares sem interferência química ou competição direta.',
    'Aplique do veículo mais leve para o mais denso.'
  );
}

export interface PlaylistConflictProductInput {
  id: string;
  name: string;
  intensityLevel: 1 | 2 | 3;
  keyActives?: string[];
  activeIngredient?: string;
}

export interface PlaylistChemicalIssue {
  kind: 'conflict' | 'caution';
  code:
    | 'multiple_level_3'
    | 'retinoid_acid_conflict'
    | 'multiple_exfoliating_acids'
    | 'retinoid_or_l3_with_vitc'
    | 'benzoila_conflict'
    | 'pair_caution';
  title: string;
  detail: string;
  productIds: string[];
}

export interface PlaylistConflictReport {
  hasConflicts: boolean;
  hasCautions: boolean;
  issues: PlaylistChemicalIssue[];
  conflicts: PlaylistChemicalIssue[];
  cautions: PlaylistChemicalIssue[];
}

function getProductActiveIds(product: PlaylistConflictProductInput): ActiveIngredientId[] {
  const seen = new Set<ActiveIngredientId>();
  const rawTokens = [
    ...(product.keyActives ?? []),
    product.activeIngredient ?? '',
    product.name ?? '',
  ];
  for (const token of rawTokens) {
    if (!token) continue;
    const direct = findActiveIngredient(token);
    if (direct) seen.add(direct.id);
    for (const extracted of extractCanonicalActivesFromText(token)) {
      seen.add(extracted.id);
    }
  }
  return [...seen];
}

export function detectPlaylistChemicalConflicts(
  products: readonly PlaylistConflictProductInput[]
): PlaylistConflictReport {
  const issues: PlaylistChemicalIssue[] = [];
  const seenKeys = new Set<string>();

  const pushIssue = (issue: PlaylistChemicalIssue, dedupKey: string) => {
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);
    issues.push(issue);
  };

  const withActives = products.map((p) => ({
    product: p,
    actives: getProductActiveIds(p),
  }));

  // Rule A: >= 2 items at intensityLevel === 3
  const level3Items = withActives.filter((item) => item.product.intensityLevel === 3);
  if (level3Items.length >= 2) {
    pushIssue(
      {
        kind: 'conflict',
        code: 'multiple_level_3',
        title: `${level3Items.length} ativos de Intensidade Máxima (Nível 3) na mesma playlist`,
        detail: `Os frascos ${level3Items.map((i) => i.product.name).join(', ')} competem na mesma camada. Pratique Skin Cycling em playlists separadas.`,
        productIds: level3Items.map((i) => i.product.id),
      },
      'multiple_level_3'
    );
  }

  // Pairwise chemical checks across different products
  for (let i = 0; i < withActives.length; i += 1) {
    for (let j = i + 1; j < withActives.length; j += 1) {
      const A = withActives[i];
      const B = withActives[j];

      // Special check: Nível 3 + Vitamina C pura across items
      const aIsL3 = A.product.intensityLevel === 3;
      const bIsL3 = B.product.intensityLevel === 3;
      const aHasVitC = A.actives.includes('vitamina_c');
      const bHasVitC = B.actives.includes('vitamina_c');
      if ((aIsL3 && bHasVitC) || (bIsL3 && aHasVitC)) {
        pushIssue(
          {
            kind: 'conflict',
            code: 'retinoid_or_l3_with_vitc',
            title: `Conflito Nível 3 + Vitamina C: ${A.product.name} + ${B.product.name}`,
            detail:
              'Evite usar Vitamina C pura no mesmo turno que produtos Nível 3 (Retinol ou Ácidos). Mantenha Vitamina C de manhã e o renovador à noite.',
            productIds: [A.product.id, B.product.id],
          },
          `l3_vitc_${[A.product.id, B.product.id].sort().join('_')}`
        );
      }

      for (const actA of A.actives) {
        for (const actB of B.actives) {
          const ev = evaluateActivesPair(actA, actB);
          if (ev.relation === 'conflict') {
            const code: PlaylistChemicalIssue['code'] =
              (RETINOID_IDS.has(actA) && EXFOLIATING_ACID_IDS.has(actB)) ||
              (RETINOID_IDS.has(actB) && EXFOLIATING_ACID_IDS.has(actA))
                ? 'retinoid_acid_conflict'
                : EXFOLIATING_ACID_IDS.has(actA) && EXFOLIATING_ACID_IDS.has(actB)
                ? 'multiple_exfoliating_acids'
                : actA === 'benzoila' || actB === 'benzoila'
                ? 'benzoila_conflict'
                : 'retinoid_or_l3_with_vitc';

            pushIssue(
              {
                kind: 'conflict',
                code,
                title: ev.headline,
                detail: `${A.product.name} + ${B.product.name}: ${ev.biologicalExplanation}`,
                productIds: [A.product.id, B.product.id],
              },
              `conflict_${code}_${[A.product.id, B.product.id].sort().join('_')}`
            );
          } else if (ev.relation === 'caution') {
            pushIssue(
              {
                kind: 'caution',
                code: 'pair_caution',
                title: ev.headline,
                detail: `${A.product.name} + ${B.product.name}: ${ev.protocolAdvice}`,
                productIds: [A.product.id, B.product.id],
              },
              `caution_${actA}_${actB}_${[A.product.id, B.product.id].sort().join('_')}`
            );
          }
        }
      }
    }
  }

  const conflicts = issues.filter((i) => i.kind === 'conflict');
  const cautions = issues.filter((i) => i.kind === 'caution');

  return {
    hasConflicts: conflicts.length > 0,
    hasCautions: cautions.length > 0,
    issues,
    conflicts,
    cautions,
  };
}

export function buildCanonicalInteractionPromptDirectives(): string {
  return `DIRETRIZES FARMACOLOGICAS CANONICAS (GROUNDING ANTI-ALUCINACAO - PROIBIDO CONTRADIZER):
1. CONFLITOS QUIMICOS ESTRITOS NO MESMO TURNO (relation="conflict"):
   - Retinoides (Retinol/Retinal) NUNCA podem ser sobrepostos no mesmo turno com Acidos Esfoliantes (Glicolico, Salicilico, Mandelico, Latico) ou Peroxido de Benzoila. Exigem Skin Cycling.
   - Multiplos Acidos Esfoliantes (AHA/BHA) NUNCA devem ser empilhados no mesmo turno.
   - Vitamina C Pura (Acido L-Ascorbico, pH ~3,2) NUNCA deve ser sobreposta no mesmo turno com Retinoides, Acidos Esfoliantes ou Peroxido de Benzoila: Vitamina C vai pela manha (Araci) e renovadores a noite (Jaci).
2. CAUTELAS CLINICAS E ZONAL LOCK (relation="caution"):
   - Queixo Pos-Lamina (24h) / Foliculite: Acidos, Retinoides, Benzoila e Vitamina C Pura devem poupar queixo e mandibula (aplicar apenas em testa e bochechas).
   - Rosacea Sinalizada: Acido Glicolico (76 g/mol) dispara flushing vascular; priorizar Azelaico, Mandelico (152 g/mol), Niacinamida, Centella Asiatica e Peptideos Matrixyl.
   - Peptideos Matrixyl: evitar misturar na mesma camada com acidos em pH < 3,5.
3. SINERGIAS COMPROVADAS (relation="synergy"):
   - Vitamina C + Filtros UV (FPS 50+) pela manha.
   - Pantenol + Centella Asiatica + Ceramidas + Acido Hialuronico para reparo de barreira, Modo SOS e pos-lamina.`;
}
