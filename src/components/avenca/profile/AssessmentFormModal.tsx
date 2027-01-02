'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type {
  AssessmentKind,
  AvencaAssessment,
  AvencaProfileState,
  GuardianAssessmentReport,
} from '@/core/avenca/types';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import styles from '../Avenca.module.scss';

export interface AssessmentFormModalProps {
  open: boolean;
  kind: 'weekly' | 'cycle_28d' | 'monthly_dossier' | null;
  profile: AvencaProfileState;
  onClose: () => void;
  onSubmitted: (
    assessment: AvencaAssessment,
    report: GuardianAssessmentReport
  ) => void;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

const KIND_TITLES: Record<'weekly' | 'cycle_28d' | 'monthly_dossier', string> = {
  weekly: 'Revisão Semanal de Pele',
  cycle_28d: 'Acompanhamento de Ciclo (28d)',
  monthly_dossier: 'Dossiê Mensal & Pacto de Cultivo',
};

export function AssessmentFormModal({
  open,
  kind,
  profile,
  onClose,
  onSubmitted,
  onNotify,
}: AssessmentFormModalProps) {
  const [comfort, setComfort] = useState('equilibrada');
  const [stingEvents, setStingEvents] = useState('0');
  const [spfCompliance, setSpfCompliance] = useState('bom');
  const [cycleDominance, setCycleDominance] = useState<string>(profile.cyclePhase);
  const [jawSensitivity, setJawSensitivity] = useState('baixa');
  const [goalNextMonth, setGoalNextMonth] = useState('');
  const [summary, setSummary] = useState('');
  const [acceptedPact, setAcceptedPact] = useState(false);
  const [useAi, setUseAi] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setComfort('equilibrada');
    setStingEvents('0');
    setSpfCompliance('bom');
    setCycleDominance(profile.cyclePhase);
    setJawSensitivity('baixa');
    setGoalNextMonth('');
    setSummary('');
    setAcceptedPact(false);
  }, [open, kind, profile.cyclePhase]);

  if (!kind) return null;

  const isCycleBlocked = kind === 'cycle_28d' && !profile.menstruates;
  const requiresPact = kind === 'monthly_dossier';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCycleBlocked) {
      onNotify('Acompanhamento de ciclo exige perfil menstrual habilitado.', 'alert');
      return;
    }
    if (requiresPact && !acceptedPact) {
      onNotify('Confirme o Pacto de Cultivo para concluir o Dossiê Mensal.', 'alert');
      return;
    }

    setSubmitting(true);
    try {
      const metrics: Record<string, unknown> =
        kind === 'weekly'
          ? {
              comfort,
              stingEvents: Number(stingEvents) || 0,
              spfCompliance,
            }
          : kind === 'cycle_28d'
            ? {
                cycleDominance,
                jawSensitivity,
                comfort,
              }
            : {
                comfort,
                spfCompliance,
                goalNextMonth: goalNextMonth.trim(),
                pactAccepted: acceptedPact,
              };

      const res = await fetch('/api/avenca/assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: kind as AssessmentKind,
          title: KIND_TITLES[kind],
          summary: summary.trim(),
          metrics,
          acceptedCultivationPact: requiresPact ? acceptedPact : true,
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
        onNotify(json.error ?? 'Erro ao registrar avaliação.', 'alert');
        return;
      }
      onNotify(`${KIND_TITLES[kind]} salvo!`, 'ok');
      onSubmitted(json.assessment, json.guardianReport);
      onClose();
    } catch {
      onNotify('Erro de rede ao salvar avaliação.', 'alert');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={KIND_TITLES[kind]}>
      {isCycleBlocked ? (
        <div className={styles.sheetStack}>
          <div className={styles.guardBanner}>
            Este instrumento é exibido apenas quando o acompanhamento menstrual está ativo em
            Identidade &amp; Biologia.
          </div>
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className={styles.sheetStack}>
          <Select
            id="assess-comfort"
            label="Sensação geral da barreira no período"
            value={comfort}
            onChange={(e) => setComfort(e.target.value)}
          >
            <option value="equilibrada">Equilibrada e confortável</option>
            <option value="ressecada">Mais ressecada / repuxando</option>
            <option value="oleosa">Mais oleosa / congestiva</option>
            <option value="sensibilizada">Sensibilizada / reativa</option>
          </Select>

          {kind === 'weekly' ? (
            <div className={styles.formGrid2}>
              <Input
                id="assess-stings"
                type="number"
                min={0}
                max={14}
                label="Episódios de ardência na semana"
                value={stingEvents}
                onChange={(e) => setStingEvents(e.target.value)}
              />
              <Select
                id="assess-spf"
                label="Consistência do protetor solar"
                value={spfCompliance}
                onChange={(e) => setSpfCompliance(e.target.value)}
              >
                <option value="excelente">Todos os dias + reforço</option>
                <option value="bom">Quase todos os dias</option>
                <option value="irregular">Irregular</option>
              </Select>
            </div>
          ) : null}

          {kind === 'cycle_28d' ? (
            <div className={styles.formGrid2}>
              <Select
                id="assess-cycle-dom"
                label="Fase com maior alteração percebida"
                value={cycleDominance}
                onChange={(e) => setCycleDominance(e.target.value)}
              >
                <option value="folicular">Folicular</option>
                <option value="ovulatoria">Ovulatória</option>
                <option value="lutea">Lútea (pré-menstrual)</option>
                <option value="menstrual">Menstrual</option>
              </Select>
              <Select
                id="assess-jaw"
                label="Sensibilidade / acne no queixo e mandíbula"
                value={jawSensitivity}
                onChange={(e) => setJawSensitivity(e.target.value)}
              >
                <option value="baixa">Baixa</option>
                <option value="moderada">Moderada</option>
                <option value="alta">Alta (nódulos/inflamação)</option>
              </Select>
            </div>
          ) : null}

          {kind === 'monthly_dossier' ? (
            <>
              <Select
                id="assess-spf-month"
                label="Balanço do FPS no mês"
                value={spfCompliance}
                onChange={(e) => setSpfCompliance(e.target.value)}
              >
                <option value="excelente">Constante</option>
                <option value="bom">Bom (5+ dias/sem)</option>
                <option value="irregular">Precisa reforço</option>
              </Select>
              <Input
                id="assess-goal-month"
                label="Prioridade para o próximo ciclo mensal"
                placeholder="Ex.: Manter barreira íntegra no frio e constância matinal"
                value={goalNextMonth}
                onChange={(e) => setGoalNextMonth(e.target.value)}
              />
            </>
          ) : null}

          <Textarea
            id="assess-summary"
            label="Relato livre (opcional)"
            placeholder="Como sua pele reagiu aos ativos e ao clima?"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />

          {requiresPact ? (
            <div className={styles.guardBanner}>
              <Toggle
                checked={acceptedPact}
                onChange={setAcceptedPact}
                label="Pacto de Cultivo Avenca"
                description="Comprometo-me a respeitar a barreira cutânea antes da pressa, pausando ácidos diante de ardência."
              />
            </div>
          ) : null}

          <Toggle
            checked={useAi}
            onChange={setUseAi}
            label="Incluir parecer personalizado via Gemini IA"
            description="Mantém blindagem determinística da matriz química."
          />

          <div className={styles.rowBetween}>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={submitting || (requiresPact && !acceptedPact)}
            >
              <Sparkles size={15} />
              {submitting ? 'Gerando parecer...' : 'Salvar e Gerar Parecer'}
            </Button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
