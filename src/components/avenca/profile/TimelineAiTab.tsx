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
  const [pulseState, setPulseState] = useState<
    'equilibrada' | 'sede_extrema' | 'pico_oleo' | 'sos'
  >('equilibrada');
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

  const latestAssessment = assessments[0] ?? null;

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
      onNotify('Ciclo 28d desativado para o seu perfil.', 'alert');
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
          pulseNote: pulseTrigger.trim(),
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
      {/* Latest Report Summary */}
      {latestAssessment ? (
        <Card compact>
          <div className={styles.stack}>
            <div className={styles.rowBetween}>
              <div className={styles.stepCopy}>
                <span className={styles.kpiLabel}>Último parecer</span>
                <strong className={styles.stepTitle}>
                  {latestAssessment.title || KIND_LABELS[latestAssessment.kind]}
                </strong>
              </div>
              <span className={styles.kpiLabel}>
                {latestAssessment.submittedAt.slice(0, 10)}
              </span>
            </div>
            <p className={styles.statusNote}>
              {latestAssessment.guardianReport?.diagnosticoBarreira || latestAssessment.summary}
            </p>
            <div className={styles.rowBetween}>
              <span className={styles.stepMeta}>
                {latestAssessment.guardianReport?.aiUsed ? 'Com apoio de IA' : 'Análise automática'}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setViewingReport({
                    title: latestAssessment.title || KIND_LABELS[latestAssessment.kind],
                    date: latestAssessment.submittedAt.slice(0, 10),
                    report: latestAssessment.guardianReport,
                  })
                }
              >
                <Sparkles size={14} />
                <span>Abrir parecer</span>
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Pending Evaluations */}
      {pendingForms.length > 0 ? (
        <Card compact>
          <div className={styles.stack}>
            <div className={styles.rowGap2}>
              <CalendarClock size={16} />
              <strong className={styles.stepTitle}>
                Avaliações pendentes ({pendingForms.length})
              </strong>
            </div>
            <div className={styles.stepList}>
              {pendingForms.map((item) => (
                <div key={item.kind} className={styles.turnoRow}>
                  <div className={styles.stepCopy}>
                    <span className={styles.stepTitle}>{item.title}</span>
                    <span className={styles.stepMeta}>{item.reason}</span>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => openPendingForm(item)}>
                    Responder
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </Card>
      ) : (
        <div className={`${styles.guardBanner} ${styles.guardBannerOk}`}>
          Todos os acompanhamentos do período estão em dia.
        </div>
      )}

      {/* Available Evaluations */}
      <Card compact>
        <div className={styles.stack}>
          <div className={styles.stepCopy}>
            <strong className={styles.stepTitle}>Nova avaliação</strong>
            <span className={styles.stepMeta}>
              Escolha uma revisão para atualizar seu plano de cuidados.
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 'var(--space-2)',
            }}
          >
            <Button variant="primary" size="sm" onClick={() => setMasterOpen(true)}>
              <ClipboardList size={14} />
              <span>Anamnese Mestra</span>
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
              Dossiê Mensal
            </Button>
          </div>
        </div>
      </Card>

      {/* Compact History */}
      <Card compact>
        <div className={styles.stack}>
          <strong className={styles.stepTitle}>Histórico de pareceres</strong>
          {assessments.length === 0 ? (
            <EmptyState
              title="Nenhum parecer registrado ainda"
              description="Complete a Anamnese Mestra ou uma Revisão Semanal para começar."
              action={
                <Button variant="primary" size="sm" onClick={() => setMasterOpen(true)}>
                  Iniciar Anamnese
                </Button>
              }
            />
          ) : (
            <div className={styles.stepList}>
              {assessments.map((item) => (
                <div key={item.id} className={styles.turnoRow}>
                  <div className={styles.stepCopy}>
                    <span className={styles.stepTitle}>
                      <FileCheck2 size={13} style={{ display: 'inline', marginRight: 5 }} />
                      {item.title || KIND_LABELS[item.kind]}
                    </span>
                    <span className={styles.stepMeta}>
                      {item.submittedAt.slice(0, 10)} ·{' '}
                      {item.guardianReport?.aiUsed ? 'Com apoio de IA' : 'Automático'}
                    </span>
                  </div>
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
                    Ver
                  </Button>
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
            <option value="sede_extrema">Ressecada / repuxando</option>
            <option value="pico_oleo">Mais oleosa hoje</option>
            <option value="sos">Sensível / pedindo calma</option>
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
              {viewingReport.report.aiUsed ? 'Com apoio de IA' : 'Análise automática'}
            </p>

            <div className={styles.stepCopy}>
              <strong>1. Como sua pele está</strong>
              <p className={styles.statusNote} style={{ marginTop: 4 }}>
                {viewingReport.report.diagnosticoBarreira}
              </p>
            </div>

            <div className={styles.stepCopy}>
              <strong>2. Plano para os próximos 7 dias</strong>
              <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                {(viewingReport.report.planoAcao7Dias ?? []).map((step, i) => (
                  <li key={i} className={styles.statusNote} style={{ marginBottom: 4 }}>
                    {step}
                  </li>
                ))}
              </ul>
            </div>

            <div className={styles.stepCopy}>
              <strong>3. Alertas e cuidados com o sol</strong>
              {(viewingReport.report.alertasQuimicos ?? []).length === 0 ? (
                <p className={styles.statusNote} style={{ marginTop: 4 }}>
                  Nenhum alerta identificado no momento.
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
              Fechar
            </Button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
