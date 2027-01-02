'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, ClipboardList, FileCheck2, Sparkles } from 'lucide-react';
import { computePendingForms, type PendingFormItem } from '@/core/avenca/assessmentsEngine';
import type {
  AvencaAssessment,
  AvencaProfileState,
  GuardianAssessmentReport,
} from '@/core/avenca/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select, Textarea } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { AssessmentFormModal } from './AssessmentFormModal';
import { MasterAnamnesisModal } from './MasterAnamnesisModal';
import styles from '../Avenca.module.scss';

export interface TimelineAiTabProps {
  profile: AvencaProfileState;
  assessments: AvencaAssessment[];
  logicalToday: string;
  initialOpenForm?: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

const KIND_LABELS: Record<AvencaAssessment['kind'], string> = {
  master_anamnesis: 'Anamnese Mestra',
  weekly: 'Revisão Semanal',
  cycle_14d: 'Ciclo 14d',
  cycle_28d: 'Ciclo 28d',
  monthly_dossier: 'Dossiê Mensal',
};

export function TimelineAiTab({
  profile,
  assessments,
  logicalToday,
  initialOpenForm,
  onRefresh,
  onNotify,
}: TimelineAiTabProps) {
  const [masterOpen, setMasterOpen] = useState(false);
  const [formKind, setFormKind] = useState<'weekly' | 'cycle_28d' | 'monthly_dossier' | null>(
    null
  );
  const [pulseOpen, setPulseOpen] = useState(false);
  const [pulseState, setPulseState] = useState<'equilibrada' | 'sede_extrema' | 'pico_oleo' | 'sos'>(
    'equilibrada'
  );
  const [pulseTrigger, setPulseTrigger] = useState('');
  const [savingPulse, setSavingPulse] = useState(false);

  const [viewingReport, setViewingReport] = useState<{
    title: string;
    date: string;
    report: GuardianAssessmentReport;
  } | null>(null);

  const pendingForms = useMemo(
    () => computePendingForms(profile, assessments, logicalToday),
    [profile, assessments, logicalToday]
  );

  useEffect(() => {
    if (!initialOpenForm) return;
    if (initialOpenForm === 'master_anamnesis') {
      setMasterOpen(true);
    } else if (initialOpenForm === 'weekly' || initialOpenForm === 'monthly_dossier') {
      setFormKind(initialOpenForm);
    } else if (initialOpenForm === 'cycle_28d' && profile.menstruates) {
      setFormKind('cycle_28d');
    } else if (initialOpenForm === 'pulse') {
      setPulseOpen(true);
    }
  }, [initialOpenForm, profile.menstruates]);

  const openPendingForm = (item: PendingFormItem) => {
    if (item.kind === 'master_anamnesis') {
      setMasterOpen(true);
    } else if (item.kind === 'cycle_28d' && !profile.menstruates) {
      onNotify('Ciclo 28d desativado para o seu perfil biológico.', 'alert');
    } else {
      setFormKind(item.kind);
    }
  };

  const handleAssessmentSaved = async (
    assessment: AvencaAssessment,
    report: GuardianAssessmentReport
  ) => {
    await onRefresh();
    setViewingReport({
      title: assessment.title || KIND_LABELS[assessment.kind],
      date: assessment.submittedAt.slice(0, 10),
      report,
    });
  };

  const handleSavePulse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPulse(true);
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'pulse',
          sensoryState: pulseState,
          triggers: pulseTrigger.trim() ? [pulseTrigger.trim()] : [],
          note: pulseTrigger.trim(),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotify(json.error ?? 'Erro ao salvar Pulso Diário.', 'alert');
        return;
      }
      onNotify('Pulso Diário registrado (+10 pts)!', 'ok');
      setPulseOpen(false);
      setPulseTrigger('');
      await onRefresh();
    } catch {
      onNotify('Erro de rede ao salvar Pulso Diário.', 'alert');
    } finally {
      setSavingPulse(false);
    }
  };

  return (
    <div className={styles.stack}>
      {pendingForms.length > 0 ? (
        <div className={styles.guardBanner}>
          <div className={styles.stack} style={{ width: '100%' }}>
            <div className={styles.rowGap2}>
              <CalendarClock size={16} />
              <strong>Formulários pendentes ({pendingForms.length})</strong>
            </div>
            {pendingForms.map((item) => (
              <div key={item.kind} className={styles.rowBetween}>
                <div>
                  <strong>{item.title}</strong>
                  <p className={styles.stepMeta}>{item.reason}</p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => openPendingForm(item)}>
                  Responder
                </Button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className={`${styles.guardBanner} ${styles.guardBannerOk}`}>
          Todos os formulários clínicos do período estão em dia.
        </div>
      )}

      <Card compact>
        <div className={styles.stack}>
          <div>
            <strong className={styles.stepTitle}>Instrumentos de Acompanhamento</strong>
            <p className={styles.stepMeta}>
              Cada registro gera o Parecer em 3 seções de Araci &amp; Jaci com base na sua
              bancada atual.
            </p>
          </div>

          <div className={styles.chipStrip}>
            <Button variant="primary" size="sm" onClick={() => setMasterOpen(true)}>
              <ClipboardList size={15} />
              Anamnese Mestra (17 passos)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setPulseOpen(true)}>
              Pulso Diário
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setFormKind('weekly')}>
              Revisão Semanal
            </Button>
            {profile.menstruates ? (
              <Button variant="secondary" size="sm" onClick={() => setFormKind('cycle_28d')}>
                Ciclo 28d
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setFormKind('monthly_dossier')}
            >
              Dossiê Mensal (Pacto)
            </Button>
          </div>
        </div>
      </Card>

      <Card compact>
        <div className={styles.stack}>
          <strong className={styles.stepTitle}>Linha do Tempo &amp; Pareceres</strong>
          {assessments.length === 0 ? (
            <EmptyState
              title="Nenhum parecer registrado ainda"
              description="Complete a Anamnese Mestra ou uma Revisão Semanal para gerar seu primeiro plano de 7 dias."
              action={
                <Button variant="primary" size="sm" onClick={() => setMasterOpen(true)}>
                  Iniciar Anamnese Mestra
                </Button>
              }
            />
          ) : (
            <div className={styles.sheetStack}>
              {assessments.map((item) => (
                <div key={item.id} className={styles.stepRow}>
                  <div className={styles.stepOrder}>
                    <FileCheck2 size={15} />
                  </div>
                  <div className={styles.stepCopy}>
                    <div className={styles.rowBetween}>
                      <strong>{item.title || KIND_LABELS[item.kind]}</strong>
                      <span className={styles.kpiLabel}>{item.submittedAt.slice(0, 10)}</span>
                    </div>
                    <p className={styles.statusNote}>
                      {item.guardianReport?.diagnosticoBarreira || item.summary}
                    </p>
                    <div className={styles.rowBetween} style={{ marginTop: 6 }}>
                      <span className={styles.kpiLabel}>
                        {item.guardianReport?.aiUsed ? 'Araci & Jaci + Gemini IA' : 'Motor Clínico'}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setViewingReport({
                            title: item.title || KIND_LABELS[item.kind],
                            date: item.submittedAt.slice(0, 10),
                            report: item.guardianReport,
                          })
                        }
                      >
                        <Sparkles size={14} />
                        Ver parecer
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <MasterAnamnesisModal
        open={masterOpen}
        onClose={() => setMasterOpen(false)}
        profile={profile}
        onSubmitted={handleAssessmentSaved}
        onNotify={onNotify}
      />

      <AssessmentFormModal
        open={formKind !== null}
        kind={formKind}
        profile={profile}
        onClose={() => setFormKind(null)}
        onSubmitted={handleAssessmentSaved}
        onNotify={onNotify}
      />

      <Sheet
        open={pulseOpen}
        onClose={() => setPulseOpen(false)}
        title="Pulso Diário da Pele"
      >
        <form onSubmit={handleSavePulse} className={styles.sheetStack}>
          <Select
            id="timeline-pulse-state"
            label="Como sua pele está respondendo hoje?"
            value={pulseState}
            onChange={(e) =>
              setPulseState(
                e.target.value as 'equilibrada' | 'sede_extrema' | 'pico_oleo' | 'sos'
              )
            }
          >
            <option value="equilibrada">Equilibrada e estável</option>
            <option value="sede_extrema">Sede extrema / repuxando</option>
            <option value="pico_oleo">Pico de oleosidade / congestão</option>
            <option value="sos">Sensibilizada / pedindo calma</option>
          </Select>

          <Textarea
            id="timeline-pulse-note"
            label="Gatilho ou observação das últimas 24h (opcional)"
            placeholder="Ex.: Banho quente demorado, lâmina pela manhã, sol forte..."
            value={pulseTrigger}
            onChange={(e) => setPulseTrigger(e.target.value)}
          />

          <div className={styles.rowBetween}>
            <Button type="button" variant="ghost" onClick={() => setPulseOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={savingPulse}>
              {savingPulse ? 'Salvando...' : 'Registrar Pulso (+10 pts)'}
            </Button>
          </div>
        </form>
      </Sheet>

      <Sheet
        open={viewingReport !== null}
        onClose={() => setViewingReport(null)}
        title={viewingReport ? `Parecer: ${viewingReport.title}` : 'Parecer Araci & Jaci'}
      >
        {viewingReport ? (
          <div className={styles.sheetStack}>
            <p className={styles.kpiLabel}>
              Emitido em {viewingReport.date} ·{' '}
              {viewingReport.report.aiUsed ? 'Enriquecido com Gemini IA' : 'Análise Determinística'}
            </p>

            <div className={styles.stepCopy}>
              <strong>1. Diagnóstico de Barreira</strong>
              <p className={styles.statusNote} style={{ marginTop: 4 }}>
                {viewingReport.report.diagnosticoBarreira}
              </p>
            </div>

            <div className={styles.stepCopy}>
              <strong>2. Plano de Ação — 7 Dias</strong>
              <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                {(viewingReport.report.planoAcao7Dias ?? []).map((step, i) => (
                  <li key={i} className={styles.statusNote} style={{ marginBottom: 4 }}>
                    {step}
                  </li>
                ))}
              </ul>
            </div>

            <div className={styles.stepCopy}>
              <strong>3. Alertas Químicos &amp; Fotoproteção</strong>
              {(viewingReport.report.alertasQuimicos ?? []).length === 0 ? (
                <p className={styles.statusNote} style={{ marginTop: 4 }}>
                  Nenhum alerta de incompatibilidade química identificado no momento.
                </p>
              ) : (
                <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                  {viewingReport.report.alertasQuimicos.map((alert, i) => (
                    <li key={i} className={styles.statusNote} style={{ marginBottom: 4 }}>
                      {alert}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Button variant="primary" onClick={() => setViewingReport(null)}>
              Fechar Parecer
            </Button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
