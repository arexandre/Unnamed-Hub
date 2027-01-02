export type ContextualTipCategory = 'produto' | 'armario' | 'clima' | 'biologia';

export interface ContextualTip {
  id: string;
  category: ContextualTipCategory;
  categoryLabel: string;
  title: string;
  body: string;
}

export const CONTEXTUAL_TIPS: readonly ContextualTip[] = [
  {
    id: 'tip_prod_sanduiche',
    category: 'produto',
    categoryLabel: 'Produto',
    title: 'Técnica do Sanduíche para Retinoides',
    body: 'Se sentir repuxamento nos cantos do nariz ou boca, aplique uma camada fina de hidratante com ceramidas antes do retinoide e outra depois.',
  },
  {
    id: 'tip_prod_fps_regra',
    category: 'produto',
    categoryLabel: 'Produto',
    title: 'Regra dos Dois Dedos no FPS',
    body: 'Para atingir o FPS declarado no rótulo, aplique o equivalente a duas linhas generosas ao longo dos dedos indicador e médio para rosto e pescoço.',
  },
  {
    id: 'tip_prod_pausa_acido',
    category: 'produto',
    categoryLabel: 'Produto',
    title: 'Pausa de 60s a 180s após Ácidos',
    body: 'Aguardar 1 a 3 minutos após séruns ácidos permite que o pH cutâneo normalize antes do hidratante, reduzindo ardência e mantendo eficácia.',
  },
  {
    id: 'tip_arm_pao_vitc',
    category: 'armario',
    categoryLabel: 'Armário',
    title: 'Vigie a cor da Vitamina C',
    body: 'Ácido L-Ascórbico fresco é translúcido ou champagne claro. Se oxidar para âmbar escuro, perde efeito antioxidante e pode manchar poros.',
  },
  {
    id: 'tip_arm_umidade_banheiro',
    category: 'armario',
    categoryLabel: 'Armário',
    title: 'Vapor do Chuveiro vs. Estabilidade',
    body: 'Guardar séruns de Retinol e Vitamina C dentro do armário fechado (longe do vapor quente) preserva a potência por mais meses.',
  },
  {
    id: 'tip_arm_pote_espatula',
    category: 'armario',
    categoryLabel: 'Armário',
    title: 'Higiene em Cremes de Pote',
    body: 'Cremes em pote têm PAO mais sensível ao contato dos dedos. Mantenha mãos recém-lavadas e tampe imediatamente após retirar a dose.',
  },
  {
    id: 'tip_cli_banho_quente',
    category: 'clima',
    categoryLabel: 'Clima',
    title: 'Água Morna Protege Ceramidas',
    body: 'Água muito quente derrete os lipídios naturais do estrato córneo em menos de 3 minutos. Enxágue o rosto na pia com água fria ou morna.',
  },
  {
    id: 'tip_cli_ar_condicionado',
    category: 'clima',
    categoryLabel: 'Clima',
    title: 'Umectante sem Selante em Ar Seco',
    body: 'Em ambientes com ar-condicionado ou baixa umidade, o Ácido Hialurônico precisa de um creme com ceramidas por cima para não perder água.',
  },
  {
    id: 'tip_cli_uva_janela',
    category: 'clima',
    categoryLabel: 'Clima',
    title: 'Radiação UVA Atravessa Vidros',
    body: 'Mesmo trabalhando em casa perto da janela ou em dias nublados, raios UVA alcançam a derme e degradam colágeno — mantenha o FPS matinal.',
  },
  {
    id: 'tip_bio_turnover_28d',
    category: 'biologia',
    categoryLabel: 'Biologia',
    title: 'Ciclo Epidérmico de 28 Dias',
    body: 'Um queratinócito leva cerca de 28 dias para migrar da camada basal à superfície. Consistência suave vence qualquer ativo agressivo pontual.',
  },
  {
    id: 'tip_bio_pos_lamina',
    category: 'biologia',
    categoryLabel: 'Biologia',
    title: 'Microfissuras Pós-Lâmina (24h)',
    body: 'A lâmina remove parte da camada córnea junto com o pelo. Poupar o queixo de ácidos e retinoides por 24h evita foliculite e ardor.',
  },
  {
    id: 'tip_bio_cortisol_barreira',
    category: 'biologia',
    categoryLabel: 'Biologia',
    title: 'Sono, Estresse e Barreira',
    body: 'Picos de cortisol aumentam citocinas inflamatórias e atrasam a recuperação de lipídios epidérmicos. Em noites curtas, simplifique a rotina.',
  },
];

export function selectContextualTip(input?: {
  categoryFilter?: ContextualTipCategory;
  excludeIds?: readonly string[];
  seedIndex?: number;
}): ContextualTip {
  const excluded = new Set(input?.excludeIds ?? []);
  const byCategory = input?.categoryFilter
    ? CONTEXTUAL_TIPS.filter((t) => t.category === input.categoryFilter)
    : [...CONTEXTUAL_TIPS];

  const available = byCategory.filter((t) => !excluded.has(t.id));
  const pool = available.length > 0 ? available : byCategory.length > 0 ? byCategory : CONTEXTUAL_TIPS;
  const idx = Math.abs(Math.floor(input?.seedIndex ?? 0)) % pool.length;
  return pool[idx];
}
