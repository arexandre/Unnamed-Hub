import type { ActiveIngredientId } from '../avenca/activesCompendium';
import { AVENCA_PRODUCT_CATALOG } from '../avenca/productCatalog';
import type {
  AvencaBottleStyle,
  AvencaProductCategory,
  BodyZone,
  PaoMonths,
} from '../avenca/types';

export type FoodCategory =
  | 'proteinas'
  | 'carboidratos'
  | 'frutas'
  | 'legumes_verduras'
  | 'laticinios'
  | 'gorduras'
  | 'bebidas'
  | 'suplementos'
  | 'lanches'
  | 'pratos_prontos'
  | 'geral';

export type ShoppingCategory =
  | 'mercado'
  | 'limpeza'
  | 'hortifruti'
  | 'pets'
  | 'farmacia'
  | 'casa';

export type PantryLocationKey = 'armario' | 'geladeira' | 'freezer' | 'limpeza' | 'outro';

export type ExerciseMuscleGroup =
  | 'quadriceps'
  | 'posterior_gluteos'
  | 'panturrilha'
  | 'costas'
  | 'peito'
  | 'ombros'
  | 'biceps'
  | 'triceps'
  | 'core'
  | 'cardio';

export type ExerciseEquipment =
  | 'livre'
  | 'maquina'
  | 'polia'
  | 'halter'
  | 'barra'
  | 'peso_corporal'
  | 'cardio';

// [id, name, category, kcal, protein, carbs, fat, fiber, sodiumMg, servingLabel, servingGrams, brand?]
export type FoodSeedTuple = readonly [
  string,
  string,
  FoodCategory,
  number,
  number,
  number,
  number,
  number,
  number,
  string,
  number,
  string?,
];

export const FOOD_SEED_TUPLES: readonly FoodSeedTuple[] = [
  // Proteinas (22)
  ['taco_frango_peito_grelhado', 'Peito de frango grelhado', 'proteinas', 159, 32.0, 0.0, 2.5, 0.0, 50, '1 filé médio (120g)', 120],
  ['taco_frango_coxa_assada', 'Coxa/sobrecoxa de frango assada sem pele', 'proteinas', 167, 26.8, 0.0, 5.8, 0.0, 74, '1 unidade média (100g)', 100],
  ['taco_patinho_moido', 'Patinho moído refogado/cozido', 'proteinas', 219, 35.9, 0.0, 7.3, 0.0, 62, '4 colheres de sopa (100g)', 100],
  ['taco_alcatra_grelhada', 'Alcatra bovina grelhada', 'proteinas', 241, 31.9, 0.0, 11.6, 0.0, 58, '1 bife médio (120g)', 120],
  ['taco_file_mignon', 'Filé mignon grelhado', 'proteinas', 220, 32.8, 0.0, 8.8, 0.0, 55, '1 bife médio (120g)', 120],
  ['taco_carne_seca_cozida', 'Carne seca dessalgada cozida', 'proteinas', 249, 39.2, 0.0, 9.1, 0.0, 980, '1 porção (80g)', 80],
  ['taco_tilapia_grelhada', 'Filé de tilápia grelhado', 'proteinas', 128, 26.2, 0.0, 2.6, 0.0, 56, '1 filé médio (120g)', 120],
  ['taco_salmao_grelhado', 'Salmão grelhado', 'proteinas', 229, 23.9, 0.0, 14.0, 0.0, 66, '1 posta média (120g)', 120],
  ['taco_sardinha_lata', 'Sardinha em lata (escorrida)', 'proteinas', 208, 24.6, 0.0, 11.5, 0.0, 410, '1 lata escorrida (84g)', 84],
  ['taco_atum_agua', 'Atum sólido em água (escorrido)', 'proteinas', 116, 25.5, 0.0, 0.8, 0.0, 320, '1 lata escorrida (120g)', 120],
  ['taco_ovo_cozido', 'Ovo de galinha cozido', 'proteinas', 146, 13.3, 0.6, 9.5, 0.0, 146, '1 unidade (50g)', 50],
  ['taco_ovo_mexido', 'Ovo mexido (sem óleo)', 'proteinas', 155, 11.2, 1.3, 11.4, 0.0, 170, '2 ovos (100g)', 100],
  ['taco_clara_ovo', 'Clara de ovo cozida', 'proteinas', 52, 10.9, 0.7, 0.2, 0.0, 166, '1 clara (33g)', 33],
  ['taco_tofu_firme', 'Tofu firme', 'proteinas', 64, 6.6, 2.1, 3.5, 0.4, 7, '1 fatia média (60g)', 60],
  ['taco_presunto_magro', 'Presunto cozido magro', 'proteinas', 94, 14.4, 2.1, 2.7, 0.0, 990, '2 fatias (30g)', 30],
  ['taco_peito_peru', 'Peito de peru defumado', 'proteinas', 102, 18.2, 1.5, 2.1, 0.0, 880, '2 fatias (30g)', 30],
  ['taco_camarao_cozido', 'Camarão cozido sem casca', 'proteinas', 90, 19.0, 0.0, 1.0, 0.0, 224, '1 porção (100g)', 100],
  ['taco_lombo_suino', 'Lombo suíno assado', 'proteinas', 210, 35.7, 0.0, 6.4, 0.0, 60, '1 fatia média (100g)', 100],
  ['taco_bisteca_suina', 'Bisteca suína grelhada', 'proteinas', 280, 28.9, 0.0, 17.5, 0.0, 68, '1 unidade (120g)', 120],
  ['taco_linguica_toscana', 'Linguiça toscana assada', 'proteinas', 296, 18.2, 1.2, 24.0, 0.0, 910, '1 gomo (60g)', 60],
  ['taco_figado_bovino', 'Fígado bovino grelhado', 'proteinas', 225, 29.9, 4.2, 9.0, 0.0, 89, '1 bife (100g)', 100],
  ['taco_merluza_cozida', 'Filé de merluza cozido', 'proteinas', 103, 21.8, 0.0, 1.1, 0.0, 95, '1 filé (120g)', 120],

  // Carboidratos & graos (24)
  ['taco_arroz_branco', 'Arroz branco cozido', 'carboidratos', 128, 2.5, 28.1, 0.2, 1.6, 1, '4 colheres de sopa (100g)', 100],
  ['taco_arroz_integral', 'Arroz integral cozido', 'carboidratos', 124, 2.6, 25.8, 1.0, 2.7, 1, '4 colheres de sopa (100g)', 100],
  ['taco_feijao_carioca', 'Feijão carioca cozido (grão + caldo)', 'carboidratos', 76, 4.8, 13.6, 0.5, 8.5, 2, '1 concha média (100g)', 100],
  ['taco_feijao_preto', 'Feijão preto cozido', 'carboidratos', 77, 4.5, 14.0, 0.5, 8.4, 2, '1 concha média (100g)', 100],
  ['taco_lentilha_cozida', 'Lentilha cozida', 'carboidratos', 93, 6.3, 16.3, 0.5, 7.9, 2, '1 concha média (100g)', 100],
  ['taco_grao_de_bico', 'Grão-de-bico cozido', 'carboidratos', 164, 8.9, 27.4, 2.6, 7.6, 7, '4 colheres de sopa (100g)', 100],
  ['taco_macarrao_cozido', 'Macarrão cozido (sem molho)', 'carboidratos', 124, 4.2, 25.1, 0.6, 1.4, 2, '1 pegador (110g)', 110],
  ['taco_batata_inglesa', 'Batata inglesa cozida', 'carboidratos', 52, 1.2, 11.9, 0.0, 1.3, 2, '1 unidade média (140g)', 140],
  ['taco_batata_doce', 'Batata-doce cozida', 'carboidratos', 77, 0.6, 18.4, 0.1, 2.2, 9, '1 fatia média (100g)', 100],
  ['taco_mandioca_cozida', 'Mandioca (aipim/macaxeira) cozida', 'carboidratos', 125, 0.6, 30.1, 0.3, 1.6, 1, '1 pedaço médio (100g)', 100],
  ['taco_pao_frances', 'Pão francês', 'carboidratos', 300, 8.0, 58.6, 3.1, 2.3, 648, '1 unidade (50g)', 50],
  ['taco_pao_forma_integral', 'Pão de forma integral', 'carboidratos', 253, 9.4, 49.9, 3.7, 6.9, 506, '2 fatias (50g)', 50],
  ['taco_pao_forma_trad', 'Pão de forma tradicional', 'carboidratos', 269, 8.3, 50.6, 3.5, 2.4, 490, '2 fatias (50g)', 50],
  ['taco_pao_de_queijo', 'Pão de queijo assado', 'carboidratos', 363, 5.1, 34.2, 24.6, 0.6, 773, '1 unidade média (40g)', 40],
  ['taco_tapioca', 'Tapioca (goma hidratada)', 'carboidratos', 240, 0.0, 59.8, 0.0, 0.5, 10, '3 colheres de sopa (60g)', 60],
  ['taco_cuscuz_milho', 'Cuscuz de milho cozido', 'carboidratos', 113, 2.2, 25.3, 0.7, 2.1, 140, '1 fatia média (100g)', 100],
  ['taco_aveia_flocos', 'Aveia em flocos', 'carboidratos', 394, 13.9, 66.6, 8.5, 9.1, 5, '2 colheres de sopa (30g)', 30],
  ['taco_granola', 'Granola tradicional', 'carboidratos', 421, 9.8, 70.5, 11.2, 6.8, 120, '3 colheres de sopa (40g)', 40],
  ['taco_bolacha_agua_sal', 'Biscoito água e sal', 'carboidratos', 432, 10.1, 68.7, 14.4, 2.5, 854, '5 unidades (30g)', 30],
  ['taco_cream_cracker', 'Biscoito cream cracker', 'carboidratos', 432, 9.2, 68.0, 14.0, 2.4, 780, '5 unidades (30g)', 30],
  ['taco_farinha_mandioca', 'Farinha de mandioca torrada', 'carboidratos', 365, 1.2, 89.2, 0.3, 6.5, 2, '2 colheres de sopa (30g)', 30],
  ['taco_polenta_cozida', 'Polenta cozida', 'carboidratos', 70, 1.6, 15.1, 0.3, 0.9, 180, '1 pedaço (100g)', 100],
  ['taco_milho_verde', 'Milho verde cozido', 'carboidratos', 96, 3.4, 21.0, 1.2, 2.4, 1, '1 espiga média (100g)', 100],
  ['taco_pipoca_natural', 'Pipoca estourada sem óleo', 'carboidratos', 387, 12.9, 77.8, 4.5, 14.5, 8, '1 tigela (30g)', 30],

  // Frutas (18)
  ['taco_banana_prata', 'Banana prata crua', 'frutas', 98, 1.3, 26.0, 0.1, 2.0, 0, '1 unidade média (70g)', 70],
  ['taco_banana_nanica', 'Banana nanica crua', 'frutas', 92, 1.4, 23.8, 0.1, 1.9, 0, '1 unidade média (90g)', 90],
  ['taco_maca_fuji', 'Maçã fuji com casca', 'frutas', 56, 0.3, 15.2, 0.0, 1.3, 0, '1 unidade média (130g)', 130],
  ['taco_laranja_pera', 'Laranja pera', 'frutas', 37, 1.0, 8.9, 0.1, 0.8, 0, '1 unidade média (140g)', 140],
  ['taco_mamao_papaia', 'Mamão papaia', 'frutas', 40, 0.5, 10.4, 0.1, 1.0, 2, '1/2 unidade (150g)', 150],
  ['taco_mamao_formosa', 'Mamão formosa', 'frutas', 45, 0.8, 11.6, 0.1, 1.8, 3, '1 fatia média (150g)', 150],
  ['taco_melancia', 'Melancia', 'frutas', 33, 0.9, 8.1, 0.0, 0.1, 0, '1 fatia média (200g)', 200],
  ['taco_melao', 'Melão', 'frutas', 29, 0.7, 7.5, 0.0, 0.3, 11, '1 fatia média (150g)', 150],
  ['taco_uva_roxa', 'Uva roxa (comum)', 'frutas', 53, 0.7, 13.6, 0.2, 0.9, 1, '1 cacho pequeno (100g)', 100],
  ['taco_morango', 'Morango', 'frutas', 30, 0.9, 6.8, 0.3, 1.7, 0, '8 unidades (100g)', 100],
  ['taco_abacate', 'Abacate', 'frutas', 96, 1.2, 6.0, 8.4, 6.3, 0, '2 colheres de sopa (60g)', 60],
  ['taco_abacaxi', 'Abacaxi pérola', 'frutas', 48, 0.9, 12.3, 0.1, 1.0, 0, '1 fatia média (80g)', 80],
  ['taco_manga_palmer', 'Manga palmer', 'frutas', 72, 0.4, 19.4, 0.2, 1.6, 1, '1/2 unidade (140g)', 140],
  ['taco_limao_taiti', 'Limão taiti (suco)', 'frutas', 22, 0.4, 7.3, 0.1, 0.3, 1, '1 unidade (50g)', 50],
  ['taco_kiwi', 'Kiwi', 'frutas', 51, 1.3, 11.5, 0.6, 2.7, 0, '1 unidade (75g)', 75],
  ['taco_goiaba_vermelha', 'Goiaba vermelha', 'frutas', 54, 1.1, 13.0, 0.4, 6.2, 0, '1 unidade média (150g)', 150],
  ['taco_pera', 'Pera williams', 'frutas', 53, 0.6, 14.0, 0.1, 3.0, 0, '1 unidade média (140g)', 140],
  ['taco_mexerica', 'Tangerina (mexerica/ponkan)', 'frutas', 38, 0.8, 9.6, 0.1, 0.9, 0, '1 unidade média (135g)', 135],

  // Legumes & verduras (18)
  ['taco_tomate', 'Tomate cru', 'legumes_verduras', 15, 1.1, 3.1, 0.2, 1.2, 1, '1 unidade média (100g)', 100],
  ['taco_alface', 'Alface crespa/americana', 'legumes_verduras', 11, 1.3, 1.7, 0.2, 1.8, 4, '4 folhas (50g)', 50],
  ['taco_brocolis_cozido', 'Brócolis cozido', 'legumes_verduras', 25, 2.1, 4.4, 0.5, 3.4, 2, '1 xícara (100g)', 100],
  ['taco_cenoura_crua', 'Cenoura crua', 'legumes_verduras', 34, 1.3, 7.7, 0.2, 3.2, 3, '1/2 unidade média (60g)', 60],
  ['taco_cenoura_cozida', 'Cenoura cozida', 'legumes_verduras', 30, 0.8, 6.7, 0.2, 2.6, 8, '3 colheres de sopa (80g)', 80],
  ['taco_abobrinha_cozida', 'Abobrinha italiana cozida', 'legumes_verduras', 15, 1.1, 3.0, 0.2, 1.6, 0, '3 colheres de sopa (100g)', 100],
  ['taco_abobora_cabotia', 'Abóbora cabotiá cozida', 'legumes_verduras', 48, 1.4, 10.8, 0.7, 2.5, 1, '3 colheres de sopa (100g)', 100],
  ['taco_cebola', 'Cebola crua', 'legumes_verduras', 39, 1.7, 8.9, 0.1, 2.2, 1, '1/2 unidade (50g)', 50],
  ['taco_couve_refogada', 'Couve manteiga refogada', 'legumes_verduras', 90, 1.7, 8.7, 6.6, 5.7, 13, '2 colheres de sopa (50g)', 50],
  ['taco_pepino', 'Pepino cru', 'legumes_verduras', 10, 0.9, 2.0, 0.0, 1.1, 0, '1/2 unidade (80g)', 80],
  ['taco_espinafre_cozido', 'Espinafre cozido', 'legumes_verduras', 23, 2.9, 3.8, 0.3, 2.4, 70, '2 colheres de sopa (60g)', 60],
  ['taco_chuchu_cozido', 'Chuchu cozido', 'legumes_verduras', 19, 0.4, 4.8, 0.0, 1.0, 0, '3 colheres de sopa (100g)', 100],
  ['taco_beterraba_cozida', 'Beterraba cozida', 'legumes_verduras', 32, 1.3, 7.2, 0.1, 1.9, 13, '3 fatias (80g)', 80],
  ['taco_vagem_cozida', 'Vagem cozida', 'legumes_verduras', 31, 1.9, 7.0, 0.2, 2.4, 1, '3 colheres de sopa (80g)', 80],
  ['taco_berinjela_cozida', 'Berinjela cozida/grelhada', 'legumes_verduras', 19, 0.7, 4.5, 0.1, 2.5, 1, '3 colheres de sopa (100g)', 100],
  ['taco_pimentao', 'Pimentão verde/vermelho cru', 'legumes_verduras', 21, 1.1, 4.9, 0.2, 2.6, 0, '1/2 unidade (50g)', 50],
  ['taco_rucula', 'Rúcula crua', 'legumes_verduras', 13, 1.8, 2.2, 0.1, 1.7, 9, '1 prato sobremesa (40g)', 40],
  ['taco_repolho', 'Repolho branco cru', 'legumes_verduras', 17, 0.9, 3.9, 0.1, 1.9, 4, '1 pires (50g)', 50],

  // Laticinios & gorduras (19)
  ['taco_leite_integral', 'Leite de vaca integral', 'laticinios', 60, 3.2, 4.7, 3.2, 0.0, 44, '1 copo (200ml)', 200],
  ['taco_leite_desnatado', 'Leite de vaca desnatado', 'laticinios', 35, 3.4, 4.9, 0.2, 0.0, 45, '1 copo (200ml)', 200],
  ['taco_leite_semidesnatado', 'Leite de vaca semidesnatado', 'laticinios', 46, 3.3, 4.8, 1.5, 0.0, 45, '1 copo (200ml)', 200],
  ['taco_iogurte_natural', 'Iogurte natural integral', 'laticinios', 61, 4.1, 4.9, 3.0, 0.0, 52, '1 pote (170g)', 170],
  ['taco_iogurte_desnatado', 'Iogurte natural desnatado', 'laticinios', 42, 4.3, 5.5, 0.2, 0.0, 55, '1 pote (160g)', 160],
  ['taco_iogurte_grego', 'Iogurte grego tradicional', 'laticinios', 97, 5.2, 8.8, 4.5, 0.0, 48, '1 pote (100g)', 100],
  ['taco_queijo_minas', 'Queijo minas frescal', 'laticinios', 264, 17.4, 3.2, 20.2, 0.0, 31, '1 fatia média (30g)', 30],
  ['taco_queijo_mussarela', 'Queijo mussarela', 'laticinios', 330, 22.6, 3.0, 25.2, 0.0, 581, '2 fatias (30g)', 30],
  ['taco_queijo_cottage', 'Queijo cottage', 'laticinios', 98, 11.1, 3.4, 4.3, 0.0, 364, '2 colheres de sopa (50g)', 50],
  ['taco_requeijao', 'Requeijão cremoso', 'laticinios', 257, 9.6, 2.4, 23.4, 0.0, 558, '1 colher de sopa (30g)', 30],
  ['taco_cream_cheese', 'Cream cheese tradicional', 'laticinios', 295, 6.2, 3.5, 28.5, 0.0, 340, '1 colher de sopa (30g)', 30],
  ['taco_manteiga', 'Manteiga com sal', 'gorduras', 726, 0.4, 0.1, 82.4, 0.0, 579, '1 ponta de faca (10g)', 10],
  ['taco_azeite_oliva', 'Azeite de oliva extravirgem', 'gorduras', 884, 0.0, 0.0, 100.0, 0.0, 0, '1 colher de sopa (13ml)', 13],
  ['taco_oleo_soja', 'Óleo de soja', 'gorduras', 884, 0.0, 0.0, 100.0, 0.0, 0, '1 colher de sopa (13ml)', 13],
  ['taco_pasta_amendoim', 'Pasta de amendoim integral', 'gorduras', 588, 25.0, 19.0, 50.0, 8.0, 5, '1 colher de sopa (15g)', 15],
  ['taco_castanha_para', 'Castanha-do-pará', 'gorduras', 643, 14.5, 15.1, 63.5, 7.9, 1, '2 unidades (8g)', 8],
  ['taco_castanha_caju', 'Castanha de caju torrada', 'gorduras', 570, 18.5, 29.1, 46.3, 3.7, 12, '10 unidades (20g)', 20],
  ['taco_amendoim_torrado', 'Amendoim torrado sem sal', 'gorduras', 606, 22.5, 18.7, 54.0, 7.8, 4, '1 colher de sopa (20g)', 20],
  ['taco_nozes', 'Nozes cruas', 'gorduras', 620, 14.0, 18.4, 59.4, 7.2, 2, '4 unidades (20g)', 20],

  // Bebidas, suplementos & refeicoes (30)
  ['taco_cafe_preto', 'Café preto coado (sem açúcar)', 'bebidas', 2, 0.2, 0.3, 0.0, 0.0, 2, '1 xícara (100ml)', 100],
  ['taco_cafe_com_leite', 'Café com leite integral (sem açúcar)', 'bebidas', 31, 1.7, 2.5, 1.6, 0.0, 23, '1 xícara (200ml)', 200],
  ['taco_suco_laranja', 'Suco de laranja natural', 'bebidas', 45, 0.7, 10.4, 0.2, 0.2, 1, '1 copo (250ml)', 250],
  ['taco_agua_coco', 'Água de coco natural', 'bebidas', 22, 0.0, 5.3, 0.0, 0.0, 2, '1 copo (200ml)', 200],
  ['taco_refrigerante_cola', 'Refrigerante sabor cola', 'bebidas', 42, 0.0, 10.6, 0.0, 0.0, 5, '1 lata (350ml)', 350],
  ['taco_refrigerante_zero', 'Refrigerante zero açúcar', 'bebidas', 0, 0.0, 0.0, 0.0, 0.0, 11, '1 lata (350ml)', 350],
  ['taco_vinho_tinto', 'Vinho tinto seco', 'bebidas', 85, 0.1, 2.6, 0.0, 0.0, 4, '1 taça (150ml)', 150],
  ['taco_cerveja_pilsen', 'Cerveja pilsen', 'bebidas', 43, 0.5, 3.6, 0.0, 0.0, 4, '1 lata (350ml)', 350],
  ['taco_cha_verde', 'Chá verde infusão (sem açúcar)', 'bebidas', 1, 0.0, 0.2, 0.0, 0.0, 1, '1 xícara (200ml)', 200],
  ['taco_whey_concentrado', 'Whey protein concentrado (pó)', 'suplementos', 400, 80.0, 10.0, 5.0, 0.0, 180, '1 scoop (30g)', 30],
  ['taco_whey_isolado', 'Whey protein isolado (pó)', 'suplementos', 370, 90.0, 2.0, 0.5, 0.0, 150, '1 scoop (30g)', 30],
  ['taco_creatina', 'Creatina monohidratada', 'suplementos', 0, 0.0, 0.0, 0.0, 0.0, 0, '1 dose (5g)', 5],
  ['taco_barra_proteina', 'Barra de proteína (média)', 'suplementos', 350, 33.3, 35.0, 10.0, 6.7, 250, '1 barra (45g)', 45],
  ['taco_hipercalorico', 'Hipercalórico (pó)', 'suplementos', 385, 18.0, 72.0, 2.5, 1.5, 160, '1 dose (100g)', 100],
  ['taco_esfiha_carne', 'Esfiha aberta de carne', 'lanches', 255, 10.5, 31.0, 9.8, 1.8, 420, '1 unidade (80g)', 80],
  ['taco_pizza_mussarela', 'Fatia de pizza mussarela', 'lanches', 278, 11.4, 30.2, 12.1, 1.8, 560, '1 fatia (100g)', 100],
  ['taco_hamburguer_smash', 'Hambúrguer smash artesanal', 'lanches', 265, 16.5, 20.0, 13.0, 1.2, 520, '1 lanche (180g)', 180],
  ['taco_acai_polpa', 'Polpa de açaí pura (sem açúcar)', 'frutas', 58, 0.8, 6.2, 3.9, 2.6, 4, '1 porção (100g)', 100],
  ['taco_acai_tigela', 'Açaí na tigela (com xarope de guaraná)', 'lanches', 110, 1.0, 21.5, 2.4, 1.8, 12, '1 tigela média (250g)', 250],
  ['taco_chocolate_70', 'Chocolate amargo 70% cacau', 'lanches', 540, 8.0, 33.0, 41.0, 10.0, 15, '4 quadrados (25g)', 25],
  ['taco_chocolate_leite', 'Chocolate ao leite', 'lanches', 540, 6.5, 59.0, 30.3, 2.2, 79, '4 quadrados (25g)', 25],
  ['taco_coxinha_frango', 'Coxinha de frango frita', 'lanches', 283, 9.8, 34.0, 12.0, 1.5, 490, '1 unidade média (100g)', 100],
  ['taco_pastel_carne', 'Pastel de carne frito', 'lanches', 345, 9.6, 36.4, 17.8, 1.4, 480, '1 unidade (100g)', 100],
  ['taco_misto_quente', 'Misto quente (pão de forma + queijo + presunto)', 'lanches', 265, 12.5, 28.0, 11.0, 1.4, 620, '1 unidade (110g)', 110],
  ['taco_omelete_2ovos', 'Omelete simples (2 ovos)', 'pratos_prontos', 165, 11.5, 1.2, 12.5, 0.0, 180, '1 omelete (110g)', 110],
  ['taco_strogonoff_frango', 'Strogonoff de frango', 'pratos_prontos', 173, 15.2, 4.1, 10.6, 0.4, 340, '1 concha (150g)', 150],
  ['taco_feijoada', 'Feijoada tradicional (porção média)', 'pratos_prontos', 155, 10.8, 11.2, 7.5, 4.8, 510, '1 concha cheia (200g)', 200],
  ['taco_baiao_de_dois', 'Baião de dois', 'pratos_prontos', 136, 5.2, 20.4, 3.6, 3.1, 290, '1 porção (150g)', 150],
  ['taco_pao_na_chapa', 'Pão francês na chapa com manteiga', 'lanches', 360, 6.8, 49.0, 14.5, 1.9, 610, '1 unidade (60g)', 60],
  ['taco_bolo_cenoura', 'Bolo de cenoura simples (sem cobertura)', 'lanches', 325, 4.8, 51.0, 11.5, 1.5, 240, '1 fatia (60g)', 60],
];

// [id, name, shoppingCategory, defaultUnit, defaultLocation, defaultOpenShelfLifeDays, isPantryTrackable]
export type ShoppingSeedTuple = readonly [
  string,
  string,
  ShoppingCategory,
  string,
  PantryLocationKey,
  number | null,
  0 | 1,
];

export const SHOPPING_SEED_TUPLES: readonly ShoppingSeedTuple[] = [
  // Mercado (40)
  ['shop_arroz_branco', 'Arroz branco 5kg', 'mercado', 'pct', 'armario', 180, 1],
  ['shop_feijao_carioca', 'Feijão carioca 1kg', 'mercado', 'pct', 'armario', 180, 1],
  ['shop_feijao_preto', 'Feijão preto 1kg', 'mercado', 'pct', 'armario', 180, 1],
  ['shop_macarrao', 'Macarrão espaguete 500g', 'mercado', 'pct', 'armario', 180, 1],
  ['shop_cafe_po', 'Café torrado e moído 500g', 'mercado', 'pct', 'armario', 60, 1],
  ['shop_acucar', 'Açúcar refinado/cristal 1kg', 'mercado', 'pct', 'armario', 365, 1],
  ['shop_adocante', 'Adoçante líquido', 'mercado', 'un', 'armario', 180, 1],
  ['shop_oleo_soja', 'Óleo de soja 900ml', 'mercado', 'un', 'armario', 180, 1],
  ['shop_azeite_oliva', 'Azeite de oliva extravirgem 500ml', 'mercado', 'un', 'armario', 180, 1],
  ['shop_sal_refinado', 'Sal refinado 1kg', 'mercado', 'pct', 'armario', 365, 1],
  ['shop_farinha_trigo', 'Farinha de trigo 1kg', 'mercado', 'pct', 'armario', 90, 1],
  ['shop_tapioca', 'Goma de tapioca 500g', 'mercado', 'pct', 'geladeira', 15, 1],
  ['shop_aveia', 'Aveia em flocos', 'mercado', 'cx', 'armario', 90, 1],
  ['shop_granola', 'Granola tradicional', 'mercado', 'pct', 'armario', 60, 1],
  ['shop_molho_tomate', 'Molho de tomate 340g', 'mercado', 'un', 'geladeira', 4, 1],
  ['shop_extrato_tomate', 'Extrato de tomate', 'mercado', 'un', 'geladeira', 5, 1],
  ['shop_leite_integral', 'Leite integral UHT 1L', 'mercado', 'L', 'geladeira', 3, 1],
  ['shop_leite_desnatado', 'Leite desnatado UHT 1L', 'mercado', 'L', 'geladeira', 3, 1],
  ['shop_creme_de_leite', 'Creme de leite 200g', 'mercado', 'un', 'geladeira', 3, 1],
  ['shop_leite_condensado', 'Leite condensado 395g', 'mercado', 'un', 'geladeira', 7, 1],
  ['shop_requeijao', 'Requeijão cremoso 200g', 'mercado', 'un', 'geladeira', 10, 1],
  ['shop_manteiga', 'Manteiga com sal 200g', 'mercado', 'un', 'geladeira', 30, 1],
  ['shop_queijo_mussarela', 'Queijo mussarela fatiado', 'mercado', 'g', 'geladeira', 7, 1],
  ['shop_presunto', 'Presunto fatiado', 'mercado', 'g', 'geladeira', 5, 1],
  ['shop_iogurte_natural', 'Iogurte natural', 'mercado', 'un', 'geladeira', 5, 1],
  ['shop_ovos', 'Ovos brancos/vermelhos (dúzia)', 'mercado', 'dz', 'geladeira', 21, 1],
  ['shop_pao_forma', 'Pão de forma', 'mercado', 'pct', 'armario', 7, 1],
  ['shop_pao_integral', 'Pão de forma integral', 'mercado', 'pct', 'armario', 7, 1],
  ['shop_peito_frango', 'Filé de peito de frango 1kg', 'mercado', 'kg', 'freezer', 90, 1],
  ['shop_carne_moida', 'Patinho moído 500g', 'mercado', 'pct', 'freezer', 90, 1],
  ['shop_file_tilapia', 'Filé de tilápia congelado', 'mercado', 'pct', 'freezer', 90, 1],
  ['shop_atum_lata', 'Atum em lata', 'mercado', 'un', 'armario', 2, 1],
  ['shop_sardinha_lata', 'Sardinha em lata', 'mercado', 'un', 'armario', 2, 1],
  ['shop_milho_lata', 'Milho verde em conserva', 'mercado', 'un', 'geladeira', 3, 1],
  ['shop_vinagre', 'Vinagre de álcool/maçã', 'mercado', 'un', 'armario', 365, 1],
  ['shop_shoyu', 'Molho shoyu', 'mercado', 'un', 'geladeira', 180, 1],
  ['shop_pimenta_reino', 'Pimenta-do-reino', 'mercado', 'un', 'armario', 365, 1],
  ['shop_oregano', 'Orégano desidratado', 'mercado', 'pct', 'armario', 180, 1],
  ['shop_pasta_amendoim', 'Pasta de amendoim integral', 'mercado', 'un', 'armario', 90, 1],
  ['shop_agua_mineral', 'Água mineral 1,5L', 'mercado', 'un', 'geladeira', 7, 1],

  // Hortifruti (20)
  ['shop_cebola', 'Cebola', 'hortifruti', 'kg', 'armario', 14, 1],
  ['shop_alho', 'Alho', 'hortifruti', 'un', 'armario', 30, 1],
  ['shop_tomate', 'Tomate', 'hortifruti', 'kg', 'geladeira', 7, 1],
  ['shop_batata_inglesa', 'Batata inglesa', 'hortifruti', 'kg', 'armario', 14, 1],
  ['shop_batata_doce', 'Batata-doce', 'hortifruti', 'kg', 'armario', 14, 1],
  ['shop_cenoura', 'Cenoura', 'hortifruti', 'kg', 'geladeira', 14, 1],
  ['shop_banana_prata', 'Banana prata', 'hortifruti', 'kg', 'armario', 5, 1],
  ['shop_maca', 'Maçã', 'hortifruti', 'kg', 'geladeira', 14, 1],
  ['shop_laranja', 'Laranja pera', 'hortifruti', 'kg', 'geladeira', 14, 1],
  ['shop_limao', 'Limão taiti', 'hortifruti', 'kg', 'geladeira', 14, 1],
  ['shop_mamao', 'Mamão papaia/formosa', 'hortifruti', 'un', 'geladeira', 5, 1],
  ['shop_abacate', 'Abacate', 'hortifruti', 'un', 'geladeira', 4, 1],
  ['shop_morango', 'Morango (bandeja)', 'hortifruti', 'un', 'geladeira', 3, 1],
  ['shop_alface', 'Alface crespa/americana', 'hortifruti', 'un', 'geladeira', 5, 1],
  ['shop_rucula', 'Rúcula', 'hortifruti', 'un', 'geladeira', 4, 1],
  ['shop_cheiro_verde', 'Cheiro-verde (salsinha/cebolinha)', 'hortifruti', 'un', 'geladeira', 5, 1],
  ['shop_brocolis', 'Brócolis', 'hortifruti', 'un', 'geladeira', 5, 1],
  ['shop_abobrinha', 'Abobrinha italiana', 'hortifruti', 'kg', 'geladeira', 7, 1],
  ['shop_abobora_cabotia', 'Abóbora cabotiá', 'hortifruti', 'kg', 'geladeira', 10, 1],
  ['shop_pepino', 'Pepino', 'hortifruti', 'kg', 'geladeira', 7, 1],

  // Limpeza & Casa (18)
  ['shop_detergente', 'Detergente líquido 500ml', 'limpeza', 'un', 'limpeza', null, 1],
  ['shop_esponja_louca', 'Esponja de cozinha', 'limpeza', 'pct', 'limpeza', null, 1],
  ['shop_sabao_liquido', 'Sabão líquido para roupas', 'limpeza', 'L', 'limpeza', null, 1],
  ['shop_amaciante', 'Amaciante de roupas', 'limpeza', 'L', 'limpeza', null, 1],
  ['shop_agua_sanitaria', 'Água sanitária 2L', 'limpeza', 'un', 'limpeza', null, 1],
  ['shop_desinfetante', 'Desinfetante multiuso', 'limpeza', 'L', 'limpeza', null, 1],
  ['shop_alcool_70', 'Álcool 70% líquido/gel', 'limpeza', 'un', 'limpeza', null, 1],
  ['shop_multiuso', 'Limpador multiuso (Veja)', 'limpeza', 'un', 'limpeza', null, 1],
  ['shop_limpa_vidros', 'Limpa vidros', 'limpeza', 'un', 'limpeza', null, 1],
  ['shop_papel_higienico', 'Papel higiênico (fardo)', 'casa', 'pct', 'limpeza', null, 1],
  ['shop_papel_toalha', 'Papel toalha', 'casa', 'pct', 'armario', null, 1],
  ['shop_guardanapo', 'Guardanapo de papel', 'casa', 'pct', 'armario', null, 1],
  ['shop_saco_lixo_50', 'Saco de lixo 50L', 'limpeza', 'pct', 'limpeza', null, 1],
  ['shop_saco_lixo_pia', 'Saco de lixo 15L/30L', 'limpeza', 'pct', 'limpeza', null, 1],
  ['shop_filtro_cafe', 'Filtro de papel para café', 'casa', 'cx', 'armario', null, 1],
  ['shop_papel_aluminio', 'Papel alumínio', 'casa', 'un', 'armario', null, 1],
  ['shop_filme_pvc', 'Filme plástico PVC', 'casa', 'un', 'armario', null, 1],
  ['shop_pilha_aa', 'Pilhas AA/AAA', 'casa', 'pct', 'outro', null, 0],

  // Pets (8)
  ['shop_racao_gato_seca', 'Ração seca para gatos', 'pets', 'kg', 'armario', 45, 1],
  ['shop_sache_gato', 'Sachê úmido para gatos', 'pets', 'un', 'armario', 2, 1],
  ['shop_areia_higienica', 'Areia higiênica para gatos', 'pets', 'pct', 'limpeza', null, 1],
  ['shop_petisco_gato', 'Petisco para gatos', 'pets', 'un', 'armario', 30, 1],
  ['shop_racao_cao_seca', 'Ração seca para cães', 'pets', 'kg', 'armario', 45, 1],
  ['shop_tapete_higienico', 'Tapete higiênico para cães', 'pets', 'pct', 'limpeza', null, 1],
  ['shop_shampoo_pet', 'Shampoo pet', 'pets', 'un', 'limpeza', null, 0],
  ['shop_saquinho_coco', 'Saquinhos coletores (pet)', 'pets', 'pct', 'outro', null, 0],

  // Farmacia (14)
  ['shop_protetor_solar', 'Protetor solar facial FPS 50+', 'farmacia', 'un', 'outro', 365, 0],
  ['shop_pasta_dente', 'Creme dental', 'farmacia', 'un', 'outro', null, 1],
  ['shop_fio_dental', 'Fio dental', 'farmacia', 'un', 'outro', null, 1],
  ['shop_sabonete_barra', 'Sabonete em barra/líquido', 'farmacia', 'un', 'outro', null, 1],
  ['shop_shampoo', 'Shampoo', 'farmacia', 'un', 'outro', null, 0],
  ['shop_condicionador', 'Condicionador', 'farmacia', 'un', 'outro', null, 0],
  ['shop_desodorante', 'Desodorante', 'farmacia', 'un', 'outro', null, 1],
  ['shop_algodao', 'Algodão em discos/bolas', 'farmacia', 'pct', 'outro', null, 1],
  ['shop_cotonete', 'Hastes flexíveis (cotonetes)', 'farmacia', 'cx', 'outro', null, 1],
  ['shop_dipirona', 'Dipirona 500mg/1g', 'farmacia', 'cx', 'outro', null, 0],
  ['shop_ibuprofeno', 'Ibuprofeno 400mg/600mg', 'farmacia', 'cx', 'outro', null, 0],
  ['shop_curativo', 'Curativo adesivo (Band-Aid)', 'farmacia', 'cx', 'outro', null, 0],
  ['shop_soro_fisiologico', 'Soro fisiológico 0,9%', 'farmacia', 'un', 'geladeira', 15, 1],
  ['shop_hidratante_labial', 'Hidratante labial', 'farmacia', 'un', 'outro', 365, 0],
];

// [id, name, brand, category, bodyZone, volume, bottleStyle, accentColor, keyActives, intensityLevel, turns, paoMonths, waitTimeSeconds]
export type SkincareSeedTuple = readonly [
  string,
  string,
  string,
  AvencaProductCategory,
  BodyZone,
  string,
  AvencaBottleStyle,
  string,
  readonly ActiveIngredientId[],
  1 | 2 | 3,
  readonly ('day' | 'night')[],
  PaoMonths,
  number,
];

const EXTRA_SKINCARE_TUPLES: readonly SkincareSeedTuple[] = [
  ['cat_vichy_mineral89', 'Minéral 89 Fortificante', 'Vichy', 'hidratante', 'face', '50ml', 'pump', '#1F3A5F', ['acido_hialuronico'], 1, ['day', 'night'], 12, 0],
  ['cat_vichy_normaderm_gel', 'Normaderm Phytosolution Gel', 'Vichy', 'limpeza', 'face', '300ml', 'pump', '#1A3626', ['acido_salicilico'], 2, ['day', 'night'], 12, 0],
  ['cat_hadalabo_shirojyun', 'Shirojyun Premium Lotion', 'Hada Labo', 'tonico', 'face', '170ml', 'pump', '#1248C8', ['vitamina_c', 'acido_hialuronico'], 1, ['day', 'night'], 12, 0],
  ['cat_skinaqua_uv', 'Super Moisture Gel FPS 50', 'Skin Aqua', 'protetor', 'face_body', '110g', 'pump', '#F2ECE1', ['filtros_uv', 'acido_hialuronico'], 1, ['day'], 12, 0],
  ['cat_neutrogena_sun_fresh', 'Sun Fresh Derm Care FPS 70', 'Neutrogena', 'protetor', 'face', '40g', 'tube', '#1248C8', ['filtros_uv', 'niacinamida'], 1, ['day'], 12, 0],
  ['cat_loreal_hyaluron_gel', 'Revitalift Hialurônico Gel de Limpeza', "L'Oréal Paris", 'limpeza', 'face', '150g', 'tube', '#6D3B7D', ['acido_hialuronico', 'acido_salicilico'], 1, ['day', 'night'], 12, 0],
  ['cat_loreal_uv_defender', 'UV Defender Fluido FPS 60', "L'Oréal Paris", 'protetor', 'face', '40g', 'tube', '#1248C8', ['filtros_uv', 'acido_hialuronico'], 1, ['day'], 12, 0],
  ['cat_principia_al10', 'Sérum Ácido Lático 10% + Kójico', 'Principia', 'acido', 'face', '30ml', 'dropper', '#1E242B', ['acido_latico'], 2, ['night'], 12, 600],
  ['cat_principia_am10', 'Sérum Ácido Mandélico 10% + Alfa-Arbutin', 'Principia', 'acido', 'face', '30ml', 'dropper', '#1E242B', ['acido_mandelico'], 2, ['night'], 12, 600],
  ['cat_creamy_latico', 'Ácido Lático 5% Emulsão', 'Creamy', 'acido', 'face', '30g', 'pump', '#D98CA3', ['acido_latico', 'niacinamida'], 2, ['night'], 12, 600],
  ['cat_creamy_vitc', 'Vitamina C Gold Sérum', 'Creamy', 'serum', 'face', '30ml', 'pump', '#C48B3B', ['vitamina_c'], 2, ['day'], 6, 0],
  ['cat_sallve_limpador_enz', 'Limpador Facial Enzimático', 'Sallve', 'limpeza', 'face', '150ml', 'pump', '#B85D3B', ['pantenol'], 1, ['day', 'night'], 12, 0],
  ['cat_sallve_tonico_ah', 'Tônico Renovador AHA 7%', 'Sallve', 'tonico', 'face', '120ml', 'pump', '#6D3B7D', ['acido_glicolico', 'acido_latico'], 2, ['night'], 12, 600],
  ['cat_oceane_niacinamide', '4You Niacinamide Facial Serum', 'Océane', 'serum', 'face', '30ml', 'dropper', '#6D3B7D', ['niacinamida', 'acido_hialuronico'], 1, ['day', 'night'], 12, 0],
  ['cat_simple_vitc', 'Solução Vitamina C 15%', 'Simple Organic', 'serum', 'face', '30ml', 'dropper', '#C48B3B', ['vitamina_c'], 2, ['day'], 6, 0],
  ['cat_bepantol_derma', 'Bepantol Derma Creme Restaurador', 'Bepantol', 'hidratante', 'face_body', '40g', 'tube', '#1248C8', ['pantenol'], 1, ['day', 'night'], 12, 0],
  ['cat_lrp_cicaplast_b5', 'Cicaplast Baume B5+ Multirreparador', 'La Roche-Posay', 'hidratante', 'face_body', '40ml', 'tube', '#1248C8', ['pantenol', 'centella_asiatica'], 1, ['day', 'night'], 12, 0],
];

export const SKINCARE_SEED_TUPLES: readonly SkincareSeedTuple[] = [
  ...AVENCA_PRODUCT_CATALOG.map(
    (p): SkincareSeedTuple => [
      p.id,
      p.name,
      p.brand,
      p.category,
      p.bodyZone,
      p.volume,
      p.bottleStyle,
      p.accentColor,
      p.keyActives,
      p.intensityLevel,
      p.turns,
      p.paoMonths,
      p.waitTimeSeconds,
    ]
  ),
  ...EXTRA_SKINCARE_TUPLES,
];

// [id, name, muscleGroup, equipment, defaultSlotHint]
export type ExerciseSeedTuple = readonly [
  string,
  string,
  ExerciseMuscleGroup,
  ExerciseEquipment,
  string,
];

export const EXERCISE_SEED_TUPLES: readonly ExerciseSeedTuple[] = [
  // Quadriceps (7)
  ['ex_agachamento_livre', 'Agachamento livre com barra', 'quadriceps', 'barra', 'Inferiores'],
  ['ex_leg_press_45', 'Leg press 45°', 'quadriceps', 'maquina', 'Inferiores'],
  ['ex_cadeira_extensora', 'Cadeira extensora', 'quadriceps', 'maquina', 'Inferiores'],
  ['ex_hack_squat', 'Agachamento hack', 'quadriceps', 'maquina', 'Inferiores'],
  ['ex_afundo_halter', 'Afundo / passada com halteres', 'quadriceps', 'halter', 'Inferiores'],
  ['ex_bulgaro', 'Agachamento búlgaro', 'quadriceps', 'halter', 'Inferiores'],
  ['ex_goblet_squat', 'Agachamento goblet', 'quadriceps', 'halter', 'Inferiores'],

  // Posterior & Gluteos (7)
  ['ex_mesa_flexora', 'Mesa flexora', 'posterior_gluteos', 'maquina', 'Inferiores'],
  ['ex_cadeira_flexora', 'Cadeira flexora', 'posterior_gluteos', 'maquina', 'Inferiores'],
  ['ex_stiff_barra', 'Stiff com barra', 'posterior_gluteos', 'barra', 'Inferiores'],
  ['ex_rdl_halter', 'Levantamento terra romeno (RDL) com halteres', 'posterior_gluteos', 'halter', 'Inferiores'],
  ['ex_elevacao_pelvica', 'Elevação pélvica (hip thrust)', 'posterior_gluteos', 'barra', 'Inferiores'],
  ['ex_cadeira_abdutora', 'Cadeira abdutora', 'posterior_gluteos', 'maquina', 'Inferiores'],
  ['ex_terra_convencional', 'Levantamento terra convencional', 'posterior_gluteos', 'barra', 'Inferiores'],

  // Panturrilha (3)
  ['ex_panturrilha_em_pe', 'Panturrilha em pé na máquina', 'panturrilha', 'maquina', 'Inferiores'],
  ['ex_panturrilha_sentado', 'Panturrilha sentado (soleo)', 'panturrilha', 'maquina', 'Inferiores'],
  ['ex_panturrilha_leg', 'Panturrilha no leg press', 'panturrilha', 'maquina', 'Inferiores'],

  // Costas (8)
  ['ex_puxada_frente', 'Puxada frente aberta (pulley)', 'costas', 'polia', 'Costas + Bíceps'],
  ['ex_puxada_triangulo', 'Puxada fechada com triângulo', 'costas', 'polia', 'Costas + Bíceps'],
  ['ex_barra_fixa', 'Barra fixa (pull-up)', 'costas', 'peso_corporal', 'Costas + Bíceps'],
  ['ex_remada_curvada', 'Remada curvada com barra', 'costas', 'barra', 'Costas + Bíceps'],
  ['ex_remada_baixa', 'Remada baixa sentada (polia)', 'costas', 'polia', 'Costas + Bíceps'],
  ['ex_remada_unilateral', 'Remada unilateral (serrote) com halter', 'costas', 'halter', 'Costas + Bíceps'],
  ['ex_remada_articulada', 'Remada articulada na máquina', 'costas', 'maquina', 'Costas + Bíceps'],
  ['ex_pulldown_corda', 'Pulldown com corda na polia', 'costas', 'polia', 'Costas + Bíceps'],

  // Peito (7)
  ['ex_supino_reto_barra', 'Supino reto com barra', 'peito', 'barra', 'Peito + Tríceps'],
  ['ex_supino_inclinado_halter', 'Supino inclinado com halteres', 'peito', 'halter', 'Peito + Tríceps'],
  ['ex_supino_maquina', 'Supino reto na máquina', 'peito', 'maquina', 'Peito + Tríceps'],
  ['ex_crucifixo_maquina', 'Crucifixo na máquina (peck deck)', 'peito', 'maquina', 'Peito + Tríceps'],
  ['ex_crossover_polia', 'Crossover na polia alta', 'peito', 'polia', 'Peito + Tríceps'],
  ['ex_flexao_bracos', 'Flexão de braços', 'peito', 'peso_corporal', 'Peito + Tríceps'],
  ['ex_crucifixo_halter', 'Crucifixo reto com halteres', 'peito', 'halter', 'Peito + Tríceps'],

  // Ombros (6)
  ['ex_desenvolvimento_halter', 'Desenvolvimento com halteres', 'ombros', 'halter', 'Ombros + Core'],
  ['ex_desenvolvimento_maquina', 'Desenvolvimento na máquina', 'ombros', 'maquina', 'Ombros + Core'],
  ['ex_elevacao_lateral_halter', 'Elevação lateral com halteres', 'ombros', 'halter', 'Ombros + Core'],
  ['ex_elevacao_lateral_polia', 'Elevação lateral na polia', 'ombros', 'polia', 'Ombros + Core'],
  ['ex_elevacao_frontal', 'Elevação frontal com halteres', 'ombros', 'halter', 'Ombros + Core'],
  ['ex_face_pull', 'Face pull na polia', 'ombros', 'polia', 'Ombros + Core'],

  // Biceps (5)
  ['ex_rosca_direta_barra', 'Rosca direta com barra W', 'biceps', 'barra', 'Costas + Bíceps'],
  ['ex_rosca_alternada', 'Rosca alternada com halteres', 'biceps', 'halter', 'Costas + Bíceps'],
  ['ex_rosca_martelo', 'Rosca martelo com halteres', 'biceps', 'halter', 'Costas + Bíceps'],
  ['ex_rosca_scott', 'Rosca Scott na máquina', 'biceps', 'maquina', 'Costas + Bíceps'],
  ['ex_rosca_polia', 'Rosca direta na polia baixa', 'biceps', 'polia', 'Costas + Bíceps'],

  // Triceps (5)
  ['ex_triceps_corda', 'Tríceps corda na polia', 'triceps', 'polia', 'Peito + Tríceps'],
  ['ex_triceps_pulley_barra', 'Tríceps pulley com barra reta', 'triceps', 'polia', 'Peito + Tríceps'],
  ['ex_triceps_frances', 'Tríceps francês com halter', 'triceps', 'halter', 'Peito + Tríceps'],
  ['ex_triceps_testa', 'Tríceps testa com barra W', 'triceps', 'barra', 'Peito + Tríceps'],
  ['ex_mergulho_paralelas', 'Mergulho nas paralelas', 'triceps', 'peso_corporal', 'Peito + Tríceps'],

  // Core (4)
  ['ex_prancha_isometrica', 'Prancha isométrica', 'core', 'peso_corporal', 'Ombros + Core'],
  ['ex_abdominal_infra', 'Abdominal infra (elevação de pernas)', 'core', 'peso_corporal', 'Ombros + Core'],
  ['ex_abdominal_crunch_polia', 'Abdominal crunch na polia', 'core', 'polia', 'Ombros + Core'],
  ['ex_russian_twist', 'Russian twist', 'core', 'peso_corporal', 'Ombros + Core'],

  // Cardio (4)
  ['ex_esteira_caminhada', 'Esteira (caminhada inclinada / corrida)', 'cardio', 'cardio', 'Cardio + Mobilidade'],
  ['ex_bicicleta_ergometrica', 'Bicicleta ergométrica', 'cardio', 'cardio', 'Cardio + Mobilidade'],
  ['ex_eliptico', 'Elíptico (transport)', 'cardio', 'cardio', 'Cardio + Mobilidade'],
  ['ex_escada_simulador', 'Escada simuladora', 'cardio', 'cardio', 'Cardio + Mobilidade'],
];
