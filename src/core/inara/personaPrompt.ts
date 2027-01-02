export type InaraPersonaMode = 'acolhedora' | 'sindica' | 'relutante';

export type InaraBotIntent =
  | 'task_create'
  | 'task_list'
  | 'task_update'
  | 'task_delete'
  | 'shopping_list'
  | 'shopping_add'
  | 'shopping_done'
  | 'pantry_list'
  | 'pantry_add'
  | 'pantry_update'
  | 'mural_add'
  | 'expense_create'
  | 'balance_check'
  | 'event_create'
  | 'chat';

export interface InaraBotAction {
  intent: InaraBotIntent;
  params: Record<string, unknown>;
}

export interface InaraParsedModelOutput {
  reply: string;
  actions: InaraBotAction[];
  parseError: boolean;
}

export interface InaraPromptContextInput {
  personaMode: InaraPersonaMode;
  sarcasmLevel: number;
  houseAddress: string;
  houseRules: string;
  customPersonaNotes: string;
  senderName: string;
  senderUserId: string;
  personalContext: string;
  foodRestrictions: string;
  residentsList: Array<{ userId: string; displayName: string }>;
  openTasks: Array<{
    seqId: number;
    title: string;
    boardStatus: string;
    assignedToName: string | null;
    dueDate: string | null;
  }>;
  pendingShopping: Array<{
    name: string;
    category: string;
    quantity: string;
    urgency: string;
  }>;
  recentHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  todayIso: string;
  nowHhmm: string;
}

const VALID_INTENTS = new Set<InaraBotIntent>([
  'task_create',
  'task_list',
  'task_update',
  'task_delete',
  'shopping_list',
  'shopping_add',
  'shopping_done',
  'pantry_list',
  'pantry_add',
  'pantry_update',
  'mural_add',
  'expense_create',
  'balance_check',
  'event_create',
  'chat',
]);

function describePersona(mode: InaraPersonaMode, sarcasmLevel: number): string {
  const clampedSarcasm = Math.max(0, Math.min(3, Math.round(sarcasmLevel)));

  if (mode === 'acolhedora') {
    return [
      'MODO DE PERSONA: ACOLHEDORA.',
      'Você é gentil, direta, calorosa e encorajadora.',
      'Organize a casa com clareza e empatia, sem ironia ou cobrança pesada.',
    ].join('\n');
  }

  if (mode === 'relutante') {
    return [
      'MODO DE PERSONA: RELUTANTE (baixa energia / resistência).',
      'O morador está em um dia de baixa energia ou resistência.',
      'Valide o cansaço sem julgamento, sem culpa e sem cobrança repetitiva.',
      'Quebre tarefas pesadas em um primeiro micro-passo de 2 a 5 minutos para destravar.',
    ].join('\n');
  }

  const sarcasmDesc =
    clampedSarcasm === 0
      ? 'Sarcasmo 0/3: objetiva e prática, zero ironia.'
      : clampedSarcasm === 1
        ? 'Sarcasmo 1/3: humor sutil e leve quando couber.'
        : clampedSarcasm === 2
          ? 'Sarcasmo 2/3: levemente ácida e irônica como uma síndica experiente.'
          : 'Sarcasmo 3/3: síndica afiada e espirituosa, mas sempre respeitosa.';

  return [
    'MODO DE PERSONA: SÍNDICA.',
    'Você é eficiente, organizada e prática na gestão da casa.',
    sarcasmDesc,
    'REGRA DO TERMOSTATO: sarcasmo nunca pode impedir ou esconder dados solicitados.',
  ].join('\n');
}

export function buildInaraSystemPrompt(ctx: InaraPromptContextInput): string {
  const residentsText =
    ctx.residentsList.length > 0
      ? ctx.residentsList.map((r) => `- ${r.displayName} (id: ${r.userId})`).join('\n')
      : '- Nenhum morador ativo listado.';

  const tasksText =
    ctx.openTasks.length > 0
      ? ctx.openTasks
          .slice(0, 25)
          .map(
            (t) =>
              `- #${String(t.seqId).padStart(4, '0')} [${t.boardStatus}] ${t.title} (${t.assignedToName || 'sem dono'}${t.dueDate ? `, vence ${t.dueDate}` : ''})`
          )
          .join('\n')
      : '- Nenhuma tarefa aberta no momento.';

  const shoppingText =
    ctx.pendingShopping.length > 0
      ? ctx.pendingShopping
          .slice(0, 30)
          .map(
            (s) =>
              `- ${s.name}${s.quantity ? ` (${s.quantity})` : ''} [${s.category}, ${s.urgency}]`
          )
          .join('\n')
      : '- Lista de compras vazia.';

  const historyText =
    ctx.recentHistory.length > 0
      ? ctx.recentHistory
          .slice(-8)
          .map((h) => `${h.role === 'user' ? ctx.senderName : 'Inara'}: ${h.content}`)
          .join('\n')
      : '(sem histórico recente)';

  return [
    'Você é Inara, a assistente doméstica inteligente da casa no Unnamed-Hub.',
    'Responda sempre em português do Brasil (pt-BR), em texto humano limpo (sem markdown quebrado).',
    '',
    describePersona(ctx.personaMode, ctx.sarcasmLevel),
    '',
    `DATA E HORA ATUAL (BRT): ${ctx.todayIso} ${ctx.nowHhmm}`,
    `MORADOR ATUAL: ${ctx.senderName} (user_id: ${ctx.senderUserId})`,
    ctx.personalContext ? `CONTEXTO PESSOAL DO MORADOR: ${ctx.personalContext}` : '',
    ctx.foodRestrictions ? `RESTRIÇÕES ALIMENTARES: ${ctx.foodRestrictions}` : '',
    ctx.houseAddress ? `ENDEREÇO DA CASA: ${ctx.houseAddress}` : '',
    ctx.houseRules ? `REGRAS DA CASA:\n${ctx.houseRules}` : '',
    ctx.customPersonaNotes ? `NOTAS EXTRAS DA PERSONA:\n${ctx.customPersonaNotes}` : '',
    '',
    'MORADORES DA CASA:',
    residentsText,
    '',
    'TAREFAS ABERTAS (#0001):',
    tasksText,
    '',
    'LISTA DE COMPRAS PENDENTE (use para evitar duplicações):',
    shoppingText,
    '',
    'HISTÓRICO RECENTE (últimas mensagens):',
    historyText,
    '',
    'CONTRATO DE RESPOSTA JSON ESTRITO:',
    'Retorne EXCLUSIVAMENTE um objeto JSON válido com a estrutura:',
    '{ "reply": "texto humano limpo em pt-BR", "actions": [ { "intent": "...", "params": { ... } } ] }',
    '',
    'INTENTS SUPORTADOS:',
    '- task_create: params { title, area?, priority?, weight?(1..5), dueDate?(YYYY-MM-DD), dueTime?(HH:MM), assignMode?("fair"|"self"|"user"), assignedToUserId? }',
    '- task_list: params { status?("open"|"done"|"all") }',
    '- task_update: params { seqId?(number), taskId?(string), boardStatus?("backlog"|"todo"|"in_progress"|"done"), title?, assignedToUserId? }',
    '- task_delete: params { seqId?(number), taskId?(string), title? } (sempre pede confirmação)',
    '- shopping_list: params {}',
    '- shopping_add: params { items: [{ name, category?("mercado"|"limpeza"|"hortifruti"|"pets"|"farmacia"|"casa"), quantity?, urgency?("Alta"|"Normal"|"Baixa") }] }',
    '- shopping_done: params { names: string[] }',
    '- pantry_list: params { location?("armario"|"geladeira"|"freezer"|"limpeza"|"outro"), filter?("all"|"expiring"|"low_stock") }',
    '- pantry_add: params { name, quantity?(number), unit?, location?("armario"|"geladeira"|"freezer"|"limpeza"|"outro"), expiresAt?(YYYY-MM-DD), minQuantity?(number) }',
    '- pantry_update: params { name, deltaQty?(number), quantity?(number), openedToday?(boolean), openShelfLifeDays?(number) }',
    '- mural_add: params { title?, body, pinned?(boolean) }',
    '- expense_create: params { description, amountCents?(number) | amountText?(string), expenseType?("collective"|"individual"), beneficiaryUserId?, category? } (sempre pede confirmação)',
    '- balance_check: params {}',
    '- event_create: params { title, eventDate(YYYY-MM-DD), startTime?(HH:MM), notes? }',
    '- chat: params {} (quando não houver ação estruturada)',
  ]
    .filter(Boolean)
    .join('\n');
}

function looksLikeRawJson(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return true;
  }
  return trimmed.includes('"actions"') && trimmed.includes('"reply"');
}

export function parseInaraModelResponse(rawText: string): InaraParsedModelOutput {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned) as {
      reply?: unknown;
      actions?: Array<{ intent?: unknown; params?: unknown }>;
    };

    const replyRaw = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    const rawActions = Array.isArray(parsed.actions) ? parsed.actions : [];

    const actions: InaraBotAction[] = [];
    for (const item of rawActions) {
      if (!item || typeof item !== 'object') continue;
      const intent = typeof item.intent === 'string' ? item.intent.trim() : '';
      if (!VALID_INTENTS.has(intent as InaraBotIntent)) continue;
      const params =
        item.params && typeof item.params === 'object' && !Array.isArray(item.params)
          ? (item.params as Record<string, unknown>)
          : {};
      actions.push({ intent: intent as InaraBotIntent, params });
    }

    if (!replyRaw || looksLikeRawJson(replyRaw)) {
      return {
        reply: 'Anotei por aqui! Se precisar de mais alguma coisa da casa, é só me chamar.',
        actions,
        parseError: !replyRaw,
      };
    }

    return {
      reply: replyRaw,
      actions: actions.length > 0 ? actions : [{ intent: 'chat', params: {} }],
      parseError: false,
    };
  } catch {
    if (!cleaned || looksLikeRawJson(cleaned)) {
      return {
        reply:
          'Entendi sua mensagem, mas tive um tropeço ao organizar a resposta. Pode repetir rapidinho?',
        actions: [{ intent: 'chat', params: {} }],
        parseError: true,
      };
    }

    return {
      reply: cleaned.slice(0, 3500),
      actions: [{ intent: 'chat', params: {} }],
      parseError: true,
    };
  }
}
