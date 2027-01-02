import type { EventPrepState, HotShowerSensitivity } from './types';

export type CrisisTypeId =
  | 'barreira_sensibilizada'
  | 'acne_foliculite'
  | 'reacao_alergica'
  | 'queimadura_solar'
  | 'ressecamento_severo'
  | 'rosacea_vermelhidao'
  | 'irritacao_pos_lamina';

export interface CrisisTypeDefinition {
  id: CrisisTypeId;
  label: string;
  zones: Array<'face' | 'body'>;
  defaultDayTotal: number;
  guidance: string;
}

export const CRISIS_TYPES: readonly CrisisTypeDefinition[] = [
  {
    id: 'barreira_sensibilizada',
    label: 'Barreira sensibilizada / Ardência',
    zones: ['face', 'body'],
    defaultDayTotal: 5,
    guidance: 'Suspenda ácidos e retinoides; foque em Ceramidas, Pantenol e limpeza suave.',
  },
  {
    id: 'acne_foliculite',
    label: 'Acne ou foliculite ativa',
    zones: ['face', 'body'],
    defaultDayTotal: 4,
    guidance: 'Evite esfoliação mecânica e óleos pesados; priorize calma folicular e FPS leve.',
  },
  {
    id: 'reacao_alergica',
    label: 'Reação alérgica / Prurido',
    zones: ['face', 'body'],
    defaultDayTotal: 5,
    guidance: 'Interrompa o produto suspeito (considere mover para Incompatíveis) e acalme com Centella/Pantenol.',
  },
  {
    id: 'queimadura_solar',
    label: 'Queimadura solar / Exposição UV',
    zones: ['face', 'body'],
    defaultDayTotal: 5,
    guidance: 'Água fria, zero esfoliantes ou vitamina C ácida; Pantenol e FPS rigoroso.',
  },
  {
    id: 'ressecamento_severo',
    label: 'Ressecamento severo / Descamação',
    zones: ['face', 'body'],
    defaultDayTotal: 4,
    guidance: 'Evite banhos muito quentes e sele umectantes com creme rico em Ceramidas.',
  },
  {
    id: 'rosacea_vermelhidao',
    label: 'Rosácea / Flushing malar',
    zones: ['face'],
    defaultDayTotal: 5,
    guidance: 'Evite calor direto, vapor e ácido glicólico; priorize Centella Asiática e Azelaico fora da crise aguda.',
  },
  {
    id: 'irritacao_pos_lamina',
    label: 'Irritação pós-lâmina / Depilação',
    zones: ['face', 'body'],
    defaultDayTotal: 3,
    guidance: 'Zonal Lock rigoroso por 24–48h; aplique Pantenol + Centella no queixo/pescoço ou área depilada.',
  },
];

export interface EventPrepEvaluation {
  active: boolean;
  eventTitle: string;
  eventDate: string | null;
  focusNote: string;
  daysUntil: number | null;
  clinicalShieldActive: boolean;
  statusLabel: string;
}

export function getSaoPauloTodayDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2027';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function computeEventPrepDaysUntil(
  eventDate: string | null | undefined,
  todaySp: string = getSaoPauloTodayDate()
): number | null {
  if (!eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todaySp)) return null;
  const [ty, tm, td] = todaySp.split('-').map(Number);
  const [ey, em, ed] = eventDate.split('-').map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td);
  const eventMs = Date.UTC(ey, em - 1, ed);
  return Math.round((eventMs - todayMs) / 86_400_000);
}

export function evaluateEventPrep(
  eventPrep: EventPrepState | null | undefined,
  todaySp: string = getSaoPauloTodayDate()
): EventPrepEvaluation {
  if (!eventPrep?.active || !eventPrep.eventDate) {
    return {
      active: false,
      eventTitle: '',
      eventDate: null,
      focusNote: '',
      daysUntil: null,
      clinicalShieldActive: false,
      statusLabel: 'Nenhum evento programado',
    };
  }

  const daysUntil = computeEventPrepDaysUntil(eventPrep.eventDate, todaySp);
  const clinicalShieldActive = daysUntil !== null && daysUntil >= 0 && daysUntil <= 5;
  const title = eventPrep.eventTitle?.trim() || 'Evento Especial';
  const focusNote = eventPrep.focusNote?.trim() || '';

  let statusLabel = `${title}`;
  if (daysUntil === null) {
    statusLabel = `${title} · data inválida`;
  } else if (daysUntil < 0) {
    statusLabel = `${title} · encerrado há ${Math.abs(daysUntil)}d`;
  } else if (daysUntil === 0) {
    statusLabel = `${title} · É hoje! Blindagem Clínica ativa`;
  } else if (clinicalShieldActive) {
    statusLabel = `${title} em ${daysUntil}d · Blindagem Clínica ativa (Nível 3 pausado)`;
  } else {
    statusLabel = `${title} em ${daysUntil}d · Preparação gradual`;
  }

  return {
    active: true,
    eventTitle: title,
    eventDate: eventPrep.eventDate,
    focusNote,
    daysUntil,
    clinicalShieldActive,
    statusLabel,
  };
}

function normalizeNlp(raw: string): string {
  return (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function extractClinicalTags(input: {
  text?: string;
  symptoms?: string[];
  triggers?: string[];
  menstruates: boolean;
  hotShowerSensitivity?: HotShowerSensitivity;
  sensoryState?: string;
}): string[] {
  const combined = normalizeNlp(
    [
      input.text ?? '',
      ...(input.symptoms ?? []),
      ...(input.triggers ?? []),
      input.sensoryState ?? '',
    ].join(' ')
  );

  const tags = new Set<string>();

  if (
    /ardor|ardencia|pinic|sensibil|queim|vermelh|descama|sos/.test(combined)
  ) {
    tags.add('#BarreiraSensibilizada');
  }
  if (/sede_extrema|ressec|repux|desidrat|seco|ar-condicionado|ar seco|umidade/.test(combined)) {
    tags.add('#TEWLElevada');
  }
  if (/lamina|barba|queixo|depil|gilete|shaved/.test(combined)) {
    tags.add('#AtritoLaminaQueixo');
  }
  if (/sol|uv|praia|queimadura|exposicao/.test(combined)) {
    tags.add('#Fotossensibilidade');
  }
  if (/banho|chuveiro|agua quente/.test(combined) || input.hotShowerSensitivity === 'alta' || input.hotShowerSensitivity === 'critica') {
    if (/banho|chuveiro|quente/.test(combined)) {
      tags.add('#BanhoQuente');
    }
  }
  if (/estresse|cortisol|ansiedade|cansac|mal dormida|insonia|sono/.test(combined)) {
    tags.add('#EstresseOxidativo');
  }
  if (/rosacea|flushing|bochecha|malar|calor/.test(combined)) {
    tags.add('#RosaceaMalar');
  }
  if (/foliculite|pelo encravado|espinha|acne|oleo|pico_oleo/.test(combined)) {
    tags.add('#FoliculiteControle');
  }
  if (/ar-condicionado|ar condicionado|voo|aviao|viagem/.test(combined)) {
    tags.add('#ArSeco');
  }

  // Rigid rule: ONLY include cycle tag when menstruates === true AND relevant context exists
  if (input.menstruates === true && /ciclo|menstrua|tpm|lutea|ovul|folicular/.test(combined)) {
    tags.add('#OscilacaoCiclica');
  }

  if (tags.size === 0) {
    tags.add('#EquilibrioCutaneo');
  }

  return [...tags];
}
