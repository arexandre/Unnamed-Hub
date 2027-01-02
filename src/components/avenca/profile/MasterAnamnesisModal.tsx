'use client';

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import type {
  AvencaAssessment,
  AvencaProfileState,
  GuardianAssessmentReport,
} from '@/core/avenca/types';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import styles from '../Avenca.module.scss';

interface AnamnesisStep {
  key: string;
  question: string;
  hint: string;
  type: 'choice' | 'multi' | 'text' | 'scale';
  options?: { value: string; label: string }[];
  placeholder?: string;
}

const ANAMNESIS_STEPS: AnamnesisStep[] = [
  {
    key: 'primary_goal',
    question: '1. Qual é o foco principal para a sua pele nos próximos 90 dias?',
    hint: 'Define a prioridade clínica entre barreira, controle de oleosidade ou uniformização.',
    type: 'choice',
    options: [
      { value: 'barreira_calma', label: 'Acalmar sensibilidade e fortalecer barreira' },
      { value: 'oleosidade_poros', label: 'Controlar brilho e cravos sem ressecar' },
      { value: 'manchas_textura', label: 'Suavizar manchas e textura irregular' },
      { value: 'prevencao_luminosidade', label: 'Prevenção, firmeza e viço diário' },
    ],
  },
  {
    key: 'morning_oiliness',
    question: '2. Como o rosto acorda ao toque logo pela manhã?',
    hint: 'Ajuda Araci a dosar a força do sabonete matinal.',
    type: 'choice',
    options: [
      { value: 'seca_repuxa', label: 'Seco ou repuxando' },
      { value: 'confortavel', label: 'Confortável e equilibrado' },
      { value: 'zona_t', label: 'Brilho só na testa, nariz e queixo' },
      { value: 'oleosa_total', label: 'Oleoso no rosto inteiro' },
    ],
  },
  {
    key: 'post_wash_feel',
    question: '3. O que você sente 15 minutos após lavar o rosto sem passar nada?',
    hint: 'Indica perda transepidérmica de água (TEWL) basal.',
    type: 'choice',
    options: [
      { value: 'repuxamento_imediato', label: 'Repuxamento imediato e desconforto' },
      { value: 'leve_secura', label: 'Leve secura nas bochechas' },
      { value: 'neutro', label: 'Neutro, sem incômodo' },
      { value: 'rebote_oleoso', label: 'Fica brilhando rápido (efeito rebote)' },
    ],
  },
  {
    key: 'sun_exposure',
    question: '4. Qual é sua exposição solar direta ou luz indireta em janela por dia?',
    hint: 'Calibra alertas de reaplicação de FPS e antioxidantes.',
    type: 'choice',
    options: [
      { value: 'menos_30m', label: 'Menos de 30 min (ambiente fechado)' },
      { value: '30m_2h', label: '30 min a 2 horas (deslocamentos/janelas)' },
      { value: 'mais_2h', label: 'Mais de 2 horas ao ar livre' },
    ],
  },
  {
    key: 'spf_habit',
    question: '5. Como está seu hábito atual de protetor solar facial?',
    hint: 'Sem julgamentos — serve para ajustar metas alcançáveis.',
    type: 'choice',
    options: [
      { value: 'todo_dia_reaplico', label: 'Uso todo dia e reaplico' },
      { value: 'manha_apenas', label: 'Uso só pela manhã' },
      { value: 'irregular', label: 'Uso às vezes quando saio' },
      { value: 'raro', label: 'Quase nunca uso' },
    ],
  },
  {
    key: 'sensitivity_triggers',
    question: '6. O que costuma deixar sua pele vermelha ou ardendo?',
    hint: 'Pode marcar mais de uma opção.',
    type: 'multi',
    options: [
      { value: 'acidos_fortes', label: 'Ácidos ou esfoliantes' },
      { value: 'fragrancia_alcool', label: 'Fragrâncias ou álcool' },
      { value: 'calor_banho', label: 'Banho quente ou clima seco' },
      { value: 'lamina_atrito', label: 'Lâmina / atrito mecânico' },
      { value: 'raramente_sensibiliza', label: 'Raramente sensibiliza' },
    ],
  },
  {
    key: 'shaving_frequency',
    question: '7. Com que frequência você passa lâmina ou depila rosto/pescoço?',
    hint: 'Alimenta o cálculo preventivo de Zonal Lock de 24h.',
    type: 'choice',
    options: [
      { value: 'nao_passo', label: 'Não uso lâmina no rosto' },
      { value: 'semanal', label: '1 a 2 vezes por semana' },
      { value: 'alternado', label: 'Dia sim, dia não ou diário' },
    ],
  },
  {
    key: 'acne_pattern',
    question: '8. Quando surgem cravos ou espinhas, onde aparecem mais?',
    hint: 'Diferencia acne congestiva de irritação folicular ou hormonal.',
    type: 'choice',
    options: [
      { value: 'raro', label: 'Quase nunca aparecem' },
      { value: 'zona_t', label: 'Nariz e testa (cravos/poros)' },
      { value: 'queixo_mandibula', label: 'Queixo, mandíbula e pescoço' },
      { value: 'bochechas_dorso', label: 'Bochechas, costas ou peito' },
    ],
  },
  {
    key: 'pigmentation_history',
    question: '9. Sua pele mancha com facilidade após espinhas, picadas ou sol?',
    hint: 'Hiperpigmentação pós-inflamatória pede fotoproteção rigorosa e ativos suaves.',
    type: 'choice',
    options: [
      { value: 'nao_mancha', label: 'Não costuma manchar' },
      { value: 'manchas_leves', label: 'Escurece um pouco e some em semanas' },
      { value: 'manchas_persistentes', label: 'Mancha fácil e demora meses para clarear' },
    ],
  },
  {
    key: 'eye_area',
    question: '10. Qual é o maior incômodo ao redor dos olhos?',
    hint: 'Direciona tolerância perto da pálpebra.',
    type: 'choice',
    options: [
      { value: 'sem_queixas', label: 'Nenhum incômodo específico' },
      { value: 'olheiras_inchaco', label: 'Olheiras ou inchaço matinal' },
      { value: 'linhas_ressecamento', label: 'Linhas finas e ressecamento' },
      { value: 'ardencia_produtos', label: 'Arde fácil com cosméticos comuns' },
    ],
  },
  {
    key: 'body_concerns',
    question: '11. Há alguma queixa recorrente na pele do corpo?',
    hint: 'Pode marcar mais de uma opção.',
    type: 'multi',
    options: [
      { value: 'canelas_secas', label: 'Ressecamento em braços e pernas' },
      { value: 'queratose_pilar', label: 'Bolinhas ásperas (queratose pilar)' },
      { value: 'foliculite_atrito', label: 'Foliculite por roupa/suor' },
      { value: 'corpo_equilibrado', label: 'Corpo tranquilo no geral' },
    ],
  },
  {
    key: 'shower_habit',
    question: '12. Qual é a temperatura e duração habitual do seu banho?',
    hint: 'Água muito quente remove lipídios protetores em poucos minutos.',
    type: 'choice',
    options: [
      { value: 'morno_rapido', label: 'Frio ou morno, até 10 minutos' },
      { value: 'quente_moderado', label: 'Quente, entre 10 e 15 minutos' },
      { value: 'muito_quente_longo', label: 'Bem quente ou demorado' },
    ],
  },
  {
    key: 'sleep_average',
    question: '13. Quantas horas de sono reparador você costuma ter por noite?',
    hint: 'O pico de reparo epidérmico acontece durante o sono profundo.',
    type: 'choice',
    options: [
      { value: 'menos_6h', label: 'Menos de 6 horas' },
      { value: '6h_7h', label: 'Entre 6 e 7 horas' },
      { value: '7h_8h', label: '7 a 8+ horas regulares' },
    ],
  },
  {
    key: 'hydration_daily',
    question: '14. Qual é sua ingestão diária aproximada de água?',
    hint: 'Complementa as missões diárias de hidratação.',
    type: 'choice',
    options: [
      { value: 'menos_1l', label: 'Menos de 1 litro' },
      { value: '1l_2l', label: 'Entre 1 e 2 litros' },
      { value: 'mais_2l', label: '2 litros ou mais' },
    ],
  },
  {
    key: 'stress_baseline',
    question: '15. Em uma escala de 1 a 5, qual é seu nível médio de estresse atual?',
    hint: 'Cortisol elevado reduz ceramidas e atrasa cicatrização.',
    type: 'scale',
  },
  {
    key: 'active_tolerance',
    question: '16. Você já usou retinoides (retinol/tretinoína) ou ácidos esfoliantes antes?',
    hint: 'Evita recomendar introdução agressiva em pele virgem de ativos.',
    type: 'choice',
    options: [
      { value: 'nunca_usei', label: 'Nunca usei / iniciante' },
      { value: 'usei_sensibilizou', label: 'Já usei, mas descamou ou ardeu' },
      { value: 'boa_tolerancia', label: 'Já uso com boa tolerância' },
    ],
  },
  {
    key: 'notes_extra',
    question: '17. Há algo importante que você gostaria de registrar para Araci & Jaci?',
    hint: 'Alergias conhecidas, tratamentos dermatológicos em curso ou metas pessoais (opcional).',
    type: 'text',
    placeholder: 'Ex.: Evito fragrância forte, trabalho em ar-condicionado o dia todo...',
  },
];

export interface MasterAnamnesisModalProps {
  open: boolean;
  onClose: () => void;
  profile: AvencaProfileState;
  onSubmitted: (
    assessment: AvencaAssessment,
    report: GuardianAssessmentReport
  ) => void;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

export function MasterAnamnesisModal({
  open,
  onClose,
  profile,
  onSubmitted,
  onNotify,
}: MasterAnamnesisModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [useAi, setUseAi] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
    setAnswers({ ...(profile.masterAnamnesis ?? {}) });
  }, [open, profile.masterAnamnesis]);

  const step = ANAMNESIS_STEPS[stepIdx];
  const progressPct = Math.round(((stepIdx + 1) / ANAMNESIS_STEPS.length) * 100);
  const currentVal = answers[step.key];

  const setChoice = (value: string) => {
    setAnswers((prev) => ({ ...prev, [step.key]: value }));
  };

  const toggleMulti = (value: string) => {
    setAnswers((prev) => {
      const curr = Array.isArray(prev[step.key]) ? (prev[step.key] as string[]) : [];
      const next = curr.includes(value)
        ? curr.filter((x) => x !== value)
        : [...curr, value];
      return { ...prev, [step.key]: next };
    });
  };

  const canAdvance = () => {
    if (step.type === 'text') return true;
    if (step.type === 'multi') {
      return Array.isArray(currentVal) && currentVal.length > 0;
    }
    if (step.type === 'scale') {
      return typeof currentVal === 'number';
    }
    return typeof currentVal === 'string' && currentVal.length > 0;
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await fetch('/api/avenca/assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'master_anamnesis',
          title: 'Anamnese Mestra (17 passos)',
          summary: String(answers.notes_extra ?? '').trim(),
          metrics: answers,
          useAi,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        assessment?: AvencaAssessment;
        guardianReport?: GuardianAssessmentReport;
      };
      if (!res.ok || !json.ok || !json.assessment || !json.guardianReport) {
        onNotify(json.error ?? 'Falha ao salvar Anamnese Mestra.', 'alert');
        return;
      }
      onNotify('Anamnese Mestra salva! Parecer de Araci & Jaci gerado.', 'ok');
      onSubmitted(json.assessment, json.guardianReport);
      onClose();
    } catch {
      onNotify('Erro de rede ao salvar Anamnese Mestra.', 'alert');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Anamnese Mestra">
      <div className={styles.sheetStack}>
        <div>
          <div className={styles.rowBetween}>
            <span className={styles.kpiLabel}>
              Passo {stepIdx + 1} de {ANAMNESIS_STEPS.length}
            </span>
            <span className={styles.kpiLabel}>{progressPct}%</span>
          </div>
          <div
            style={{
              height: 6,
              marginTop: 6,
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--bg-subtle)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                backgroundColor: 'var(--brand-primary)',
                transition: 'width 180ms ease',
              }}
            />
          </div>
        </div>

        <div className={styles.stepCopy}>
          <strong className={styles.stepTitle}>{step.question}</strong>
          <p className={styles.stepMeta}>{step.hint}</p>
        </div>

        {step.type === 'choice' && step.options ? (
          <div className={styles.stack}>
            {step.options.map((opt) => {
              const selected = currentVal === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={`${styles.chip} ${selected ? styles.chipActive : ''}`}
                  style={{ textAlign: 'left', padding: '10px 12px', borderRadius: 'var(--radius-md)' }}
                  onClick={() => setChoice(opt.value)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        ) : null}

        {step.type === 'multi' && step.options ? (
          <div className={styles.chipStrip}>
            {step.options.map((opt) => {
              const list = Array.isArray(currentVal) ? (currentVal as string[]) : [];
              const selected = list.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={`${styles.chip} ${selected ? styles.chipActive : ''}`}
                  onClick={() => toggleMulti(opt.value)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        ) : null}

        {step.type === 'scale' ? (
          <div className={styles.chipStrip}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={`${styles.chip} ${currentVal === n ? styles.chipActive : ''}`}
                onClick={() => setAnswers((prev) => ({ ...prev, [step.key]: n }))}
              >
                {n} {n === 1 ? '(Calmo)' : n === 5 ? '(Intenso)' : ''}
              </button>
            ))}
          </div>
        ) : null}

        {step.type === 'text' ? (
          <div className={styles.sheetStack}>
            <Textarea
              id="anamnesis-notes"
              label="Observações finais (opcional)"
              placeholder={step.placeholder}
              value={typeof currentVal === 'string' ? currentVal : ''}
              onChange={(e) =>
                setAnswers((prev) => ({ ...prev, [step.key]: e.target.value }))
              }
            />
            <Toggle
              checked={useAi}
              onChange={setUseAi}
              label="Enriquecer parecer final com Gemini IA"
              description="Cruza suas 17 respostas com a bancada respeitando a matriz química."
            />
          </div>
        ) : null}

        {stepIdx === 0 && typeof currentVal !== 'string' ? (
          <Input
            id="anamnesis-city-hint"
            label="Cidade atual (opcional)"
            placeholder="Ex.: São Paulo, Curitiba..."
            value={typeof answers.city_snapshot === 'string' ? answers.city_snapshot : profile.city || ''}
            onChange={(e) =>
              setAnswers((prev) => ({ ...prev, city_snapshot: e.target.value }))
            }
          />
        ) : null}

        <div className={styles.rowBetween}>
          <Button
            variant="ghost"
            disabled={stepIdx === 0 || submitting}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          >
            <ChevronLeft size={16} />
            Voltar
          </Button>

          {stepIdx < ANAMNESIS_STEPS.length - 1 ? (
            <Button
              variant="primary"
              disabled={!canAdvance()}
              onClick={() => setStepIdx((i) => Math.min(ANAMNESIS_STEPS.length - 1, i + 1))}
            >
              Avançar
              <ChevronRight size={16} />
            </Button>
          ) : (
            <Button variant="primary" disabled={submitting} onClick={handleSubmit}>
              <Sparkles size={16} />
              {submitting ? 'Gerando parecer...' : 'Concluir Anamnese'}
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
