import { SKIN_TYPE_LABELS, type HotShowerSensitivity, type SkinType } from './types';

export type ActiveIngredientId =
  | 'retinol'
  | 'acido_glicolico'
  | 'acido_salicilico'
  | 'acido_mandelico'
  | 'acido_azelaico'
  | 'acido_latico'
  | 'vitamina_c'
  | 'niacinamida'
  | 'acido_hialuronico'
  | 'ceramidas'
  | 'pantenol'
  | 'centella_asiatica'
  | 'peptideos_matrixyl'
  | 'benzoila'
  | 'cafeina'
  | 'filtros_uv';

export type ActiveTurnRecommendation =
  | 'Manhã'
  | 'Noite'
  | 'Manhã e Noite'
  | 'Manhã (Reaplicar a cada 2–3h)';

export interface ActiveCompatibilityContext {
  skinType: SkinType;
  suspectedConditions?: string[];
  medications?: Array<{ name: string; active: boolean; photosensitiveAlert?: boolean }>;
  hotShowerSensitivity?: HotShowerSensitivity;
  chinSensitized?: boolean;
  sosActive?: boolean;
}

export interface ActiveIngredientData {
  id: ActiveIngredientId;
  name: string;
  canonicalLabel: string;
  aliases: string[];
  category: string;
  mainFunction: string;
  phRange: string;
  mechanism: string;
  intensityLevel: 1 | 2 | 3;
  photosensitive: boolean;
  oxidationAlert: string | null;
  idealTurn: ActiveTurnRecommendation;
  guardian: 'Araci' | 'Jaci' | 'Araci & Jaci';
  indicatedSkinTypes: SkinType[];
  indicatedSkinTypesLabel: string;
  howItWorks: string;
  barbaCaution: string;
  synergiesWith: string[];
  avoidSameTurnWith: string[];
  whyCompatible: (profile: ActiveCompatibilityContext) => string;
}

export const ACTIVES_COMPENDIUM: Record<ActiveIngredientId, ActiveIngredientData> = {
  retinol: {
    id: 'retinol',
    name: 'Retinol / Retinoides',
    canonicalLabel: 'Retinol & Retinoides (0,1% a 1,0% / Encapsulado)',
    aliases: [
      'retinol',
      'retinol puro',
      'nano retinol',
      'retinol encapsulado',
      'retinal',
      'retinaldeído',
      'retinoide',
      'tretinoína',
      'adapaleno',
      'granactive retinoid',
    ],
    category: 'Retinoide de Renovação Epidérmica & Pró-Colágeno',
    mainFunction: 'Renovação celular noturna, síntese de colágeno e desobstrução folicular.',
    phRange: 'pH 5,5 – 6,5 (conversão enzimática em ácido retinoico)',
    mechanism: 'Ligação aos receptores nucleares RAR/RXR em queratinócitos e fibroblastos.',
    intensityLevel: 3,
    photosensitive: true,
    oxidationAlert:
      'Altamente sensível à luz, calor e oxigênio; prefira embalagens opacas/airless e descarte se escurecer para âmbar forte.',
    idealTurn: 'Noite',
    guardian: 'Jaci',
    indicatedSkinTypes: ['normal', 'mista', 'oleosa', 'seca'],
    indicatedSkinTypesLabel:
      'Peles Normais, Mistas, Oleosas e Sensíveis adaptadas (em versão encapsulada).',
    howItWorks:
      'Liga-se aos receptores nucleares RAR/RXR dos queratinócitos e fibroblastos, inibindo metaloproteinases que degradam colágeno, normalizando a descamação folicular e suavizando linhas e manchas.',
    barbaCaution:
      'Zonal Lock Obrigatório: suspenda no queixo e pescoço por 24h após a lâmina para evitar dermatite retinóide irritativa.',
    synergiesWith: ['Ceramidas', 'Niacinamida', 'Pantenol', 'Ácido Hialurônico'],
    avoidSameTurnWith: [
      'Ácido Glicólico',
      'Ácido Salicílico',
      'Ácido Mandélico',
      'Ácido Lático',
      'Peróxido de Benzoíla',
      'Vitamina C Pura',
    ],
    whyCompatible: (profile) => {
      const hasPhotoMed = profile.medications?.some((m) => m.active && m.photosensitiveAlert);
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      if (hasPhotoMed) {
        return 'Cautela Farmácia Interna: há medicação fotossensibilizante ativa. Evite associar Retinoides sem liberação médica.';
      }
      return `Na sua Pele ${skinLabel}, deve ser usado à noite em pele seca (2–3x/semana), selado com hidratante de barreira e seguido de FPS 50 pela manhã.`;
    },
  },

  acido_glicolico: {
    id: 'acido_glicolico',
    name: 'Ácido Glicólico',
    canonicalLabel: 'Ácido Glicólico (AHA • 5% a 10%)',
    aliases: ['ácido glicólico', 'acido glicolico', 'glicólico', 'glicolico'],
    category: 'Alfa-Hidroxiácido de Baixo Peso Molecular (76 g/mol)',
    mainFunction: 'Esfoliação química superficial, luminosidade e estímulo epidérmico.',
    phRange: 'pH 3,2 – 4,0 (ácido livre)',
    mechanism: 'Rompe desmossomos entre corneócitos e penetra rápido pelo baixo peso molecular (76 g/mol).',
    intensityLevel: 3,
    photosensitive: true,
    oxidationAlert: null,
    idealTurn: 'Noite',
    guardian: 'Jaci',
    indicatedSkinTypes: ['normal', 'mista', 'oleosa'],
    indicatedSkinTypesLabel:
      'Peles Normais, Mistas e Resistentes (contraindicado em crises de Rosácea).',
    howItWorks:
      'Menor molécula entre os AHAs (76 g/mol): penetra rapidamente na epiderme, rompe a coesão dos corneócitos antigos, acelera o turnover celular e estimula glicosaminoglicanos.',
    barbaCaution:
      'Bloqueio Estrito Pós-Lâmina: penetração ultrarrápida provoca ardência imediata em pele recém-barbeada. Poupe queixo e pescoço por 24h.',
    synergiesWith: ['Ácido Hialurônico', 'Ceramidas', 'Pantenol'],
    avoidSameTurnWith: [
      'Retinol / Retinoides',
      'Ácido Salicílico',
      'Ácido Mandélico',
      'Ácido Lático',
      'Peróxido de Benzoíla',
      'Vitamina C Pura',
    ],
    whyCompatible: (profile) => {
      const hasRosacea = profile.suspectedConditions?.includes('rosacea');
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      if (hasRosacea) {
        return `Cautela na Pele ${skinLabel}: com sinalização de Rosácea, o peso molecular de 76 g/mol do Glicólico pode disparar flushing nas bochechas. Prefira Mandélico ou Azelaico.`;
      }
      return `Potente renovador noturno para sua Pele ${skinLabel}: entrega viço rápido quando intercalado com noites reparadoras (Skin Cycling).`;
    },
  },

  acido_salicilico: {
    id: 'acido_salicilico',
    name: 'Ácido Salicílico',
    canonicalLabel: 'Ácido Salicílico (BHA • 0,5% a 2%)',
    aliases: ['ácido salicílico', 'acido salicilico', 'salicílico', 'salicilico', 'bha'],
    category: 'Beta-Hidroxiácido Lipossolúvel',
    mainFunction: 'Desobstrução de poros, controle de cravos e prevenção de foliculite.',
    phRange: 'pH 3,0 – 4,0 (lipossolúvel)',
    mechanism: 'Dissolve sebo oxidado no infundíbulo folicular e reduz inflamação queratótica.',
    intensityLevel: 3,
    photosensitive: false,
    oxidationAlert: null,
    idealTurn: 'Noite',
    guardian: 'Jaci',
    indicatedSkinTypes: ['mista', 'oleosa'],
    indicatedSkinTypesLabel: 'Peles Mistas, Oleosas, Acneicas ou com tendência a poros obstruídos.',
    howItWorks:
      'Por ser lipossolúvel, atravessa o manto sebáceo e dissolve o sebo oxidado dentro do poro, reduzindo comedões, pústulas e pelos encravados.',
    barbaCaution:
      'Zonal Lock Obrigatório: não aplique nas primeiras 24h após passar lâmina no queixo; use 48h depois para desencravar fios.',
    synergiesWith: ['Niacinamida', 'Ácido Hialurônico', 'Pantenol', 'Ceramidas'],
    avoidSameTurnWith: [
      'Retinol / Retinoides',
      'Ácido Glicólico',
      'Ácido Mandélico',
      'Ácido Lático',
      'Peróxido de Benzoíla',
      'Vitamina C Pura',
    ],
    whyCompatible: (profile) => {
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      if (profile.skinType === 'seca' || profile.skinType === 'sensivel') {
        return `Para sua Pele ${skinLabel}, aplique o Ácido Salicílico apenas pontualmente na Zona T ou em lesões isoladas.`;
      }
      return `Excelente para sua Pele ${skinLabel}: desobstrui poros da Zona T e previne comedões em noites alternadas.`;
    },
  },

  acido_mandelico: {
    id: 'acido_mandelico',
    name: 'Ácido Mandélico',
    canonicalLabel: 'Ácido Mandélico (AHA • 5% a 10%)',
    aliases: ['ácido mandélico', 'acido mandelico', 'mandélico', 'mandelico'],
    category: 'Alfa-Hidroxiácido de Alto Peso Molecular (152 g/mol)',
    mainFunction: 'Renovação gentil, uniformização de manchas e ação antibacteriana folicular.',
    phRange: 'pH 3,5 – 4,2',
    mechanism: 'Molécula grande (152 g/mol) de penetração lenta e uniforme, com ação antitirosinase.',
    intensityLevel: 3,
    photosensitive: true,
    oxidationAlert: null,
    idealTurn: 'Noite',
    guardian: 'Jaci',
    indicatedSkinTypes: ['mista', 'oleosa', 'sensivel', 'normal'],
    indicatedSkinTypesLabel:
      'Peles Mistas, Oleosas, Sensíveis e Fototipos III–VI (baixo risco de mancha rebote).',
    howItWorks:
      'Com molécula duas vezes maior que o glicólico (152 g/mol), penetra devagar e uniformemente pelo estrato córneo, renovando textura e clareando marcas pós-acne sem picos de ardor.',
    barbaCaution:
      'Zonal Lock Ativo: nos dias de lâmina, aplique apenas em testa e bochechas e poupe o queixo por 24h.',
    synergiesWith: ['Ceramidas', 'Pantenol', 'Centella Asiática', 'Niacinamida'],
    avoidSameTurnWith: [
      'Retinol / Retinoides',
      'Ácido Glicólico',
      'Ácido Salicílico',
      'Ácido Lático',
      'Vitamina C Pura',
    ],
    whyCompatible: (profile) => {
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      return `O AHA mais equilibrado para sua Pele ${skinLabel}: renova poros e marcas pós-inflamatórias sem provocar rebote vascular.`;
    },
  },

  acido_azelaico: {
    id: 'acido_azelaico',
    name: 'Ácido Azelaico',
    canonicalLabel: 'Ácido Azelaico (10% a 15%)',
    aliases: ['ácido azelaico', 'acido azelaico', 'azelaico', 'azeloglicina'],
    category: 'Ácido Dicarboxílico Anti-Rosácea & Despigmentante Seletivo',
    mainFunction: 'Controle de rosácea, vermelhidão pós-acne (PIE), foliculite e melasma.',
    phRange: 'pH 4,8 – 5,5',
    mechanism: 'Inibe calicreína-5, catelicidinas inflamatórias e tirosinase apenas em melanócitos hiperativos.',
    intensityLevel: 2,
    photosensitive: false,
    oxidationAlert: null,
    idealTurn: 'Manhã e Noite',
    guardian: 'Araci & Jaci',
    indicatedSkinTypes: ['sensivel', 'mista', 'oleosa', 'normal'],
    indicatedSkinTypesLabel:
      'Padrão-ouro para Peles com Rosácea, Foliculite, Acne Adulta e Manchas (PIE/PIH).',
    howItWorks:
      'Desacelera mediadores inflamatórios da rosácea, normaliza a queratinização do folículo e clareia manchas sem afinar o estrato córneo nem causar fotossensibilidade.',
    barbaCaution:
      'Pode causar leve pinicação transitória; aguarde 12h após a lâmina para aplicar sobre o queixo.',
    synergiesWith: ['Niacinamida', 'Centella Asiática', 'Pantenol', 'Ceramidas', 'Filtros UV'],
    avoidSameTurnWith: ['Ácido Glicólico', 'Ácido Salicílico', 'Retinol / Retinoides na mesma camada'],
    whyCompatible: (profile) => {
      const hasRosacea = profile.suspectedConditions?.includes('rosacea');
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      if (hasRosacea) {
        return `Match clínico ideal para sua Pele ${skinLabel} com Rosácea: trata eritema, pápulas e marcas sem sensibilizar a barreira.`;
      }
      return `Ativo multifuncional seguro para sua Pele ${skinLabel}: uniformiza o tom e acalma folículos sem fototoxicidade.`;
    },
  },

  acido_latico: {
    id: 'acido_latico',
    name: 'Ácido Lático',
    canonicalLabel: 'Ácido Lático (AHA Umectante • 5% a 10%)',
    aliases: ['ácido lático', 'acido latico', 'lático', 'latico', 'lactato'],
    category: 'Alfa-Hidroxiácido Higroscópico (90 g/mol)',
    mainFunction: 'Esfoliação suave com retenção de hidratação e melhora de textura áspera.',
    phRange: 'pH 3,5 – 4,2',
    mechanism: 'Renova corneócitos enquanto integra o Fator Natural de Hidratação (NMF) e estimula ceramidas.',
    intensityLevel: 2,
    photosensitive: true,
    oxidationAlert: null,
    idealTurn: 'Noite',
    guardian: 'Jaci',
    indicatedSkinTypes: ['seca', 'normal', 'mista', 'sensivel'],
    indicatedSkinTypesLabel:
      'Peles Secas, Desidratadas, Normais ou com queratose pilar (braços/pernas).',
    howItWorks:
      'Com peso molecular intermediário (90 g/mol) e forte afinidade pela água, promove renovação superficial sem ressecar, elevando a hidratação do estrato córneo.',
    barbaCaution:
      'Evite aplicar no queixo por 24h após a lâmina para prevenir ardência por pH ácido.',
    synergiesWith: ['Ácido Hialurônico', 'Ceramidas', 'Pantenol'],
    avoidSameTurnWith: [
      'Retinol / Retinoides',
      'Ácido Glicólico',
      'Ácido Salicílico',
      'Ácido Mandélico',
      'Vitamina C Pura',
    ],
    whyCompatible: (profile) => {
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      return `Boa porta de entrada para renovação em Pele ${skinLabel}: esfolia mantendo água na epiderme.`;
    },
  },

  vitamina_c: {
    id: 'vitamina_c',
    name: 'Vitamina C / L-Ascórbico',
    canonicalLabel: 'Vitamina C Pura (Ácido L-Ascórbico 10%–15% & Derivados)',
    aliases: [
      'vitamina c',
      'ácido l-ascórbico',
      'acido l-ascorbico',
      'l-ascórbico',
      'ascorbico',
      'ascorbyl',
      'vitamina c pura',
    ],
    category: 'Antioxidante Primário & Cofator de Colágeno',
    mainFunction: 'Neutralização de radicais livres diurnos, viço e suporte ao protetor solar.',
    phRange: 'pH 2,8 – 3,5 (forma pura) ou pH ~5,5 (derivados)',
    mechanism: 'Doa elétrons para neutralizar espécies reativas de oxigênio e atua como cofator da prolil-hidroxilase.',
    intensityLevel: 2,
    photosensitive: false,
    oxidationAlert:
      'Oxida facilmente com ar, calor e luz: se o sérum ficar marrom/alaranjado escuro, perdeu potência antioxidante e pode manchar poros.',
    idealTurn: 'Manhã',
    guardian: 'Araci',
    indicatedSkinTypes: ['mista', 'normal', 'seca', 'oleosa', 'sensivel'],
    indicatedSkinTypesLabel:
      'Todos os tipos de pele (pausar a forma ácida pura em crises SOS ou barreira ferida).',
    howItWorks:
      'Neutraliza radicais livres gerados por UVA/UVB e poluição que atravessam os filtros solares, inibe tirosinase e estimula a hidroxilação do pró-colágeno.',
    barbaCaution:
      'A forma pura em pH ~3,2 pinica sobre o queixo recém-raspado. No dia da barba matinal, poupe a mandíbula.',
    synergiesWith: ['Filtros Físicos/Químicos (FPS 50+)', 'Ácido Hialurônico', 'Cafeína'],
    avoidSameTurnWith: [
      'Retinol / Retinoides',
      'Ácido Glicólico',
      'Ácido Salicílico',
      'Ácido Mandélico',
      'Ácido Lático',
      'Peróxido de Benzoíla',
    ],
    whyCompatible: (profile) => {
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      return `Escudo matinal para sua Pele ${skinLabel}: potencializa a fotoproteção da Araci antes do FPS 50.`;
    },
  },

  niacinamida: {
    id: 'niacinamida',
    name: 'Niacinamida',
    canonicalLabel: 'Niacinamida (Vitamina B3 • 4% a 10%)',
    aliases: ['niacinamida', 'vitamina b3', 'nicotinamida', 'niacinamide'],
    category: 'Modulador de Barreira & Seborregulador',
    mainFunction: 'Equilíbrio de oleosidade, reforço de ceramidas e redução de vermelhidão.',
    phRange: 'pH 5,0 – 7,0',
    mechanism: 'Precursora de NAD+/NADP+, estimula biossíntese de ceramidas e reduz transferência de melanossomas.',
    intensityLevel: 2,
    photosensitive: false,
    oxidationAlert: null,
    idealTurn: 'Manhã e Noite',
    guardian: 'Araci & Jaci',
    indicatedSkinTypes: ['mista', 'oleosa', 'sensivel', 'normal', 'seca'],
    indicatedSkinTypesLabel:
      'Todos os tipos de pele — destaque para Mista, Oleosa, Sensível e com Rosácea.',
    howItWorks:
      'Estimula a síntese natural de ceramidas no estrato córneo, modula a produção de sebo na Zona T, reduz transferência de pigmento pós-acne e acalma eritema.',
    barbaCaution:
      'Segura para o queixo pós-lâmina até 5%: ajuda a acalmar a inflamação folicular sem arder.',
    synergiesWith: ['Ácido Hialurônico', 'Pantenol', 'Ceramidas', 'Retinol', 'Ácido Azelaico'],
    avoidSameTurnWith: [
      'Vitamina C pura (Ácido L-Ascórbico) na mesma palma em peles muito reativas (risco de rubor transitório).',
    ],
    whyCompatible: (profile) => {
      const hasRosacea = profile.suspectedConditions?.includes('rosacea');
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      if (hasRosacea) {
        return `Ideal para sua Pele ${skinLabel} com tendência à Rosácea: fortalece a barreira capilar e controla o brilho da Zona T sem agredir.`;
      }
      return `Compatível com sua Pele ${skinLabel}: reforça ceramidas próprias e equilibra poros em ambos os turnos.`;
    },
  },

  acido_hialuronico: {
    id: 'acido_hialuronico',
    name: 'Ácido Hialurônico',
    canonicalLabel: 'Ácido Hialurônico Multi-Peso Molecular',
    aliases: ['ácido hialurônico', 'acido hialuronico', 'hialurônico', 'hialuronico', 'hialuronato'],
    category: 'Umectante Biomimético & Retentor Hídrico',
    mainFunction: 'Hidratação aquosa imediata sem oleosidade e preenchimento superficial.',
    phRange: 'pH 5,0 – 7,0',
    mechanism: 'Glicosaminoglicano higroscópico que retém água na matriz epidérmica.',
    intensityLevel: 1,
    photosensitive: false,
    oxidationAlert: null,
    idealTurn: 'Manhã e Noite',
    guardian: 'Araci & Jaci',
    indicatedSkinTypes: ['mista', 'oleosa', 'seca', 'sensivel', 'normal'],
    indicatedSkinTypesLabel: 'Universal — seguro inclusive em Modo SOS e pós-lâmina.',
    howItWorks:
      'Retém grande volume de água na superfície e nas camadas superiores da epiderme, devolvendo turgor e elasticidade sem obstruir poros.',
    barbaCaution:
      '100% seguro e recomendado pós-lâmina para devolver hidratação ao queixo sem ardência.',
    synergiesWith: ['Peptídeos Matrixyl', 'Pantenol', 'Niacinamida', 'Ceramidas', 'Retinol'],
    avoidSameTurnWith: [
      'Nenhuma incompatibilidade química — em ar muito seco (< 30%), sele por cima com creme de ceramidas.',
    ],
    whyCompatible: (profile) => {
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      return `Hidratação leve para sua Pele ${skinLabel}: repõe água epidérmica sem estimular oleosidade.`;
    },
  },

  ceramidas: {
    id: 'ceramidas',
    name: 'Ceramidas',
    canonicalLabel: 'Ceramidas Biomiméticas (NP, AP, EOP + Colesterol)',
    aliases: ['ceramidas', 'ceramida', 'colesterol', 'reparo de barreira', 'creme barreira'],
    category: 'Cimento Lipídico Estrutural do Estrato Córneo',
    mainFunction: 'Reconstrução da barreira cutânea e bloqueio da perda de água (TEWL).',
    phRange: 'pH 5,0 – 6,0',
    mechanism: 'Recompõe as lamelas lipídicas intercelulares na proporção fisiológica com colesterol e ácidos graxos.',
    intensityLevel: 1,
    photosensitive: false,
    oxidationAlert: null,
    idealTurn: 'Manhã e Noite',
    guardian: 'Araci & Jaci',
    indicatedSkinTypes: ['seca', 'sensivel', 'mista', 'normal', 'oleosa'],
    indicatedSkinTypesLabel:
      'Todos os tipos de pele — pilar de recuperação noturna, banhos quentes e Modo SOS.',
    howItWorks:
      'Compõem cerca de 50% da matriz lipídica entre os queratinócitos, selando a perda transepidérmica de água (TEWL) e bloqueando irritantes externos.',
    barbaCaution:
      'Excelente selagem pós-lâmina: restaura o manto hidrolipídico removido pelo barbear.',
    synergiesWith: ['Pantenol', 'Centella Asiática', 'Niacinamida', 'Retinol', 'Ácido Hialurônico'],
    avoidSameTurnWith: [
      'Zero conflitos químicos — aplique após séruns aquosos para não impedir sua absorção.',
    ],
    whyCompatible: (profile) => {
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      return `Pilar estrutural para sua Pele ${skinLabel}: repõe os lipídios removidos por banhos quentes, vento seco ou ácidos.`;
    },
  },

  pantenol: {
    id: 'pantenol',
    name: 'Pantenol',
    canonicalLabel: 'D-Pantenol (Pró-Vitamina B5 • 2% a 5%)',
    aliases: ['pantenol', 'd-pantenol', 'vitamina b5', 'pantotênico', 'pantotenico'],
    category: 'Epitelizante & Reparador de Microfissuras',
    mainFunction: 'Cicatrização rápida de barreira, conforto imediato e alívio pós-lâmina.',
    phRange: 'pH 4,5 – 7,0',
    mechanism: 'Converte-se em Ácido Pantotênico (CoA) acelerando a epitelização e reduzindo eritema.',
    intensityLevel: 1,
    photosensitive: false,
    oxidationAlert: null,
    idealTurn: 'Manhã e Noite',
    guardian: 'Araci & Jaci',
    indicatedSkinTypes: ['sensivel', 'seca', 'mista', 'normal', 'oleosa'],
    indicatedSkinTypesLabel:
      'Todos os tipos de pele — padrão-ouro para barreira sensibilizada, Modo SOS e pós-lâmina.',
    howItWorks:
      'Acelera a regeneração epitelial para fechar microfissuras, atrai água para o estrato córneo e acalma ardência e prurido.',
    barbaCaution:
      'Ativo Nº 1 Pós-Lâmina: reduz imediatamente o ardor do barbear e protege os folículos.',
    synergiesWith: ['Centella Asiática', 'Ceramidas', 'Ácido Hialurônico', 'Niacinamida'],
    avoidSameTurnWith: ['Zero conflitos químicos — compatível com toda a bancada.'],
    whyCompatible: (profile) => {
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      return `Bálsamo biológico para sua Pele ${skinLabel}: devolve conforto imediato após ácidos, calor ou lâmina.`;
    },
  },

  centella_asiatica: {
    id: 'centella_asiatica',
    name: 'Centella Asiática',
    canonicalLabel: 'Centella Asiática (Cica • Madecassoside)',
    aliases: [
      'centella asiática',
      'centella asiatica',
      'centella',
      'cica',
      'madecassoside',
      'asiaticoside',
    ],
    category: 'Fito-Calmante Neurovascular & Anti-Inflamatório',
    mainFunction: 'Redução de vermelhidão vascular, calma de rosácea e recuperação pós-crise.',
    phRange: 'pH 5,0 – 6,5',
    mechanism: 'Triterpenos inibem citocinas pró-inflamatórias (IL-1β, TNF-α) e acalmam terminações neurovasculares.',
    intensityLevel: 1,
    photosensitive: false,
    oxidationAlert: null,
    idealTurn: 'Manhã e Noite',
    guardian: 'Araci & Jaci',
    indicatedSkinTypes: ['sensivel', 'mista', 'seca', 'normal', 'oleosa'],
    indicatedSkinTypesLabel:
      'Ideal para Peles Sensíveis, com Rosácea, Acne Inflamatória, Modo SOS e Pós-Barba.',
    howItWorks:
      'Madecassoside e asiaticoside desaceleram o flushing vascular, aliviam ardência e organizam a síntese de colágeno reparador durante a recuperação da barreira.',
    barbaCaution:
      'Altamente recomendada pós-lâmina: bloqueia a cascata inflamatória que gera foliculite.',
    synergiesWith: ['Pantenol', 'Ceramidas', 'Niacinamida', 'Ácido Azelaico'],
    avoidSameTurnWith: ['Zero incompatibilidades — funciona como amortecedor universal.'],
    whyCompatible: (profile) => {
      const hasRosacea = profile.suspectedConditions?.includes('rosacea');
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      if (hasRosacea) {
        return `Essencial para sua Pele ${skinLabel} com Rosácea sinalizada: acalma o calor malar e protege microvasos.`;
      }
      return `Aliado calmante para sua Pele ${skinLabel}: reduz vermelhidão e acelera o reparo pós-crise.`;
    },
  },

  peptideos_matrixyl: {
    id: 'peptideos_matrixyl',
    name: 'Peptídeos Matrixyl',
    canonicalLabel: 'Peptídeos Biomiméticos (Matrixyl / Argireline / Peptídeos)',
    aliases: ['peptídeos matrixyl', 'peptídeos', 'peptideos', 'matrixyl', 'argireline'],
    category: 'Mensageiros Celulares Pró-Colágeno & Firmeza',
    mainFunction: 'Estímulo de firmeza e densidade dérmica sem esfoliação ou ardência.',
    phRange: 'pH 5,0 – 7,0 (sensíveis a pH < 3,5)',
    mechanism: 'Matrikinas sinalizam fibroblastos para produzir colágeno, elastina e fibronectina.',
    intensityLevel: 1,
    photosensitive: false,
    oxidationAlert: null,
    idealTurn: 'Manhã e Noite',
    guardian: 'Araci & Jaci',
    indicatedSkinTypes: ['mista', 'sensivel', 'normal', 'seca', 'oleosa'],
    indicatedSkinTypesLabel:
      'Todos os tipos de pele — ótima opção pró-colágeno para peles com Rosácea ou descanso de barreira.',
    howItWorks:
      'Fragmentos biomiméticos de aminoácidos enviam sinal reparador aos fibroblastos, melhorando firmeza e textura sem afinar a epiderme nem fotossensibilizar.',
    barbaCaution:
      'Totalmente seguro pós-lâmina: veículo em sérum/aquagel firma e hidrata sem arder.',
    synergiesWith: ['Ácido Hialurônico', 'Niacinamida', 'Ceramidas', 'Cafeína'],
    avoidSameTurnWith: [
      'Ácidos livres ou Vitamina C Pura em pH < 3,5 na mesma camada (risco de hidrólise peptídica).',
    ],
    whyCompatible: (profile) => {
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      return `Tratamento gentil para sua Pele ${skinLabel}: estimula firmeza até nas noites de Descanso da Barreira.`;
    },
  },

  benzoila: {
    id: 'benzoila',
    name: 'Peróxido de Benzoíla',
    canonicalLabel: 'Peróxido de Benzoíla (2,5% a 5%)',
    aliases: [
      'peróxido de benzoíla',
      'peroxido de benzoila',
      'benzoíla',
      'benzoila',
      'benzoyl peroxide',
    ],
    category: 'Agente Oxidativo Bactericida Anti-Acne',
    mainFunction: 'Eliminação rápida de C. acnes em espinhas inflamadas e foliculite ativa.',
    phRange: 'pH 4,5 – 6,0 (ação oxidante)',
    mechanism: 'Libera oxigênio ativo dentro do folículo, eliminando bactérias anaeróbias sem induzir resistência.',
    intensityLevel: 3,
    photosensitive: true,
    oxidationAlert:
      'Agente oxidante forte: oxida vitamina C e retinoides por contato direto e desbota tecidos/toalhas.',
    idealTurn: 'Noite',
    guardian: 'Jaci',
    indicatedSkinTypes: ['oleosa', 'mista'],
    indicatedSkinTypesLabel:
      'Uso pontual ou em sabonetes de contato curto para Pele Oleosa/Acneica (evitar em Rosácea).',
    howItWorks:
      'Libera radicais de oxigênio no interior do folículo, reduzindo drasticamente C. acnes e lesões inflamatórias sem criar resistência bacteriana.',
    barbaCaution:
      'Bloqueio Estrito Pós-Lâmina: causa irritação severa e ressecamento em pele recém-barbeada. Aguarde 48h.',
    synergiesWith: ['Pantenol', 'Ceramidas (após enxágue/pausa)', 'Centella Asiática'],
    avoidSameTurnWith: [
      'Retinol / Retinoides (inativa e irrita)',
      'Vitamina C Pura (oxida imediatamente)',
      'Ácido Glicólico',
      'Ácido Salicílico',
      'Ácido Mandélico',
    ],
    whyCompatible: (profile) => {
      const hasRosacea = profile.suspectedConditions?.includes('rosacea');
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      if (hasRosacea) {
        return `Evite na Pele ${skinLabel} com Rosácea: a oxidação superficial agrava eritema e ressecamento.`;
      }
      return `Na sua Pele ${skinLabel}, restrinja o Peróxido de Benzoíla a uso pontual ou sabonete de enxágue rápido longe de retinoides.`;
    },
  },

  cafeina: {
    id: 'cafeina',
    name: 'Cafeína',
    canonicalLabel: 'Cafeína (2% a 5% • Área dos Olhos & Drenagem)',
    aliases: ['cafeína', 'cafeina', 'caffeine', 'chá verde', 'egcg'],
    category: 'Vasoconstritor Tópico & Antioxidante Drenante',
    mainFunction: 'Redução de bolsas matinais, inchaço palpebral e suporte antioxidante.',
    phRange: 'pH 5,0 – 6,5',
    mechanism: 'Promove vasoconstrição suave local, inibe fosfodiesterase e auxilia na drenagem de edema periocular.',
    intensityLevel: 1,
    photosensitive: false,
    oxidationAlert: null,
    idealTurn: 'Manhã',
    guardian: 'Araci',
    indicatedSkinTypes: ['mista', 'oleosa', 'normal', 'seca', 'sensivel'],
    indicatedSkinTypesLabel: 'Todos os tipos de pele — foco na região dos olhos e rosto inchado.',
    howItWorks:
      'Estimula microcirculação superficial e vasoconstrição suave na região periocular, diminuindo edema matinal (bolsas) e olheiras vasculares.',
    barbaCaution: 'Sem restrições pós-barba — uso típico na área dos olhos e terço superior.',
    synergiesWith: ['Peptídeos Matrixyl', 'Ácido Hialurônico', 'Vitamina C', 'Niacinamida'],
    avoidSameTurnWith: ['Zero incompatibilidades químicas conhecidas.'],
    whyCompatible: (profile) => {
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      return `Excelente passo matinal da Araci para sua Pele ${skinLabel}: desincha olheiras e potencializa o cuidado antioxidante.`;
    },
  },

  filtros_uv: {
    id: 'filtros_uv',
    name: 'Filtros Físicos/Químicos',
    canonicalLabel: 'Filtros Solares Físicos/Químicos (FPS 50+ UVA/UVB)',
    aliases: [
      'filtros_uv',
      'filtros físicos/químicos',
      'filtros uva/uvb',
      'fotoproteção fps 50',
      'protetor solar',
      'fps',
      'fps 50',
      'fps 60',
      'óxido de zinco',
      'dióxido de titânio',
      'tinosorb',
    ],
    category: 'Escudo Fotoprotetor contra Radiação UV & Luz Visível',
    mainFunction: 'Proteção contra fotoenvelhecimento, manchas e proteção de tratamentos noturnos.',
    phRange: 'pH 5,5 – 7,5 (filme polimérico contínuo)',
    mechanism: 'Absorve, reflete e dispersa fótons UVA/UVB antes que danifiquem DNA e colágeno.',
    intensityLevel: 1,
    photosensitive: false,
    oxidationAlert: null,
    idealTurn: 'Manhã (Reaplicar a cada 2–3h)',
    guardian: 'Araci',
    indicatedSkinTypes: ['mista', 'oleosa', 'seca', 'sensivel', 'normal'],
    indicatedSkinTypesLabel: 'Obrigatório para todos os tipos de pele e fototipos.',
    howItWorks:
      'Filtros orgânicos modernos e minerais formam um filme uniforme que bloqueia a radiação UVA/UVB, preservando o colágeno e evitando manchas rebote.',
    barbaCaution:
      'No queixo recém-barbeado, prefira texturas fluidas sem álcool denat. para evitar ardência.',
    synergiesWith: ['Vitamina C / L-Ascórbico', 'Niacinamida', 'Ácido Hialurônico', 'Ceramidas'],
    avoidSameTurnWith: [
      'Nunca dilua o protetor misturando outro creme na palma da mão (rompe o filme de proteção UV).',
    ],
    whyCompatible: (profile) => {
      const skinLabel = SKIN_TYPE_LABELS[profile.skinType] ?? 'Mista';
      return `Passo inegociável da Guardiã Araci para sua Pele ${skinLabel}: protege todo o ganho dos tratamentos noturnos.`;
    },
  },
};

export const ACTIVES_LIST: ActiveIngredientData[] = Object.values(ACTIVES_COMPENDIUM);

function normalizeToken(raw: string): string {
  return (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function findActiveIngredient(query: string): ActiveIngredientData | null {
  const clean = normalizeToken(query);
  if (!clean) return null;

  for (const item of ACTIVES_LIST) {
    if (normalizeToken(item.id) === clean || normalizeToken(item.name) === clean) {
      return item;
    }
  }

  for (const item of ACTIVES_LIST) {
    for (const alias of item.aliases) {
      const normAlias = normalizeToken(alias);
      if (normAlias && (clean.includes(normAlias) || normAlias.includes(clean))) {
        return item;
      }
    }
  }

  return null;
}

export function extractCanonicalActivesFromText(text: string): ActiveIngredientData[] {
  const clean = normalizeToken(text);
  if (!clean) return [];

  const found: ActiveIngredientData[] = [];
  const seen = new Set<ActiveIngredientId>();

  for (const item of ACTIVES_LIST) {
    const matched = item.aliases.some((alias) => {
      const normAlias = normalizeToken(alias);
      return normAlias.length >= 3 && clean.includes(normAlias);
    });
    if (matched && !seen.has(item.id)) {
      seen.add(item.id);
      found.push(item);
    }
  }

  return found;
}
