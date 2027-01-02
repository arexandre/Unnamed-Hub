'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { isPostShaveLockActive } from '@/core/avenca/clinicalEngine';
import {
  CRISIS_TYPES,
  evaluateEventPrep,
  type CrisisTypeId,
} from '@/core/avenca/clinicalTriage';
import type {
  AvencaProfileState,
  AvencaSosCrisis,
  AvencaSosLog,
  FaceZoneKey,
  FaceZoneState,
} from '@/core/avenca/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { InteractiveFaceMap } from './InteractiveFaceMap';
import { ClinicalBodySvg, ClinicalFaceSvg } from './SosIllustrations';
import styles from '../Avenca.module.scss';

const SYMPTOM_OPTIONS = [
  'Ardência ao aplicar',
  'Vermelhidão visível',
  'Descamação / repuxamento',
  'Coceira / prurido',
  'Bolhinhas / foliculite',
  'Calor local',
];

export interface AvencaSosPanelProps {
  profile: AvencaProfileState;
  activeSosCrisis: AvencaSosCrisis | null;
  logicalToday: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

export function AvencaSosPanel({
  profile,
  activeSosCrisis,
  logicalToday,
  onRefresh,
  onNotify,
}: AvencaSosPanelProps) {
  const [sosLogs, setSosLogs] = useState<AvencaSosLog[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalLogs, setTotalLogs] = useState(0);
  const [loadingLogs, setLoadingLogs] = useState(true);

  // Triage Modal
  const [triageOpen, setTriageOpen] = useState(false);
  const [targetZone, setTargetZone] = useState<'face' | 'body'>('face');
  const [crisisTypeId, setCrisisTypeId] = useState<CrisisTypeId>('barreira_sensibilizada');
  const [severity, setSeverity] = useState(3);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [whatHappened, setWhatHappened] = useState('');
  const [durationLabel, setDurationLabel] = useState('Hoje');
  const [note, setNote] = useState('');
  const [triageBusy, setTriageBusy] = useState(false);

  // Event Prep Modal
  const [eventOpen, setEventOpen] = useState(false);
  const [evActive, setEvActive] = useState(Boolean(profile.eventPrep?.active));
  const [evTitle, setEvTitle] = useState(profile.eventPrep?.eventTitle ?? '');
  const [evDate, setEvDate] = useState(profile.eventPrep?.eventDate ?? '');
  const [evFocus, setEvFocus] = useState(profile.eventPrep?.focusNote ?? '');
  const [evBusy, setEvBusy] = useState(false);

  // OS Detail Modal
  const [selectedLog, setSelectedLog] = useState<AvencaSosLog | null>(null);

  const loadSosHistory = useCallback(async (targetPage: number) => {
    setLoadingLogs(true);
    try {
      const res = await fetch(`/api/avenca/sos?page=${targetPage}&limit=10`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        ok: boolean;
        logs?: AvencaSosLog[];
        page?: number;
        totalPages?: number;
        total?: number;
      };
      if (res.ok && json.ok) {
        setSosLogs(json.logs ?? []);
        setPage(json.page ?? targetPage);
        setTotalPages(json.totalPages ?? 1);
        setTotalLogs(json.total ?? 0);
      }
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    void loadSosHistory(1);
  }, [loadSosHistory]);

  const eventEval = useMemo(
    () => evaluateEventPrep(profile.eventPrep, logicalToday),
    [profile.eventPrep, logicalToday]
  );

  const postShaveLockActive = useMemo(
    () => isPostShaveLockActive(profile.faceZones, profile.shavedAt),
    [profile.faceZones, profile.shavedAt]
  );

  // Tira-Teima severity numbers
  const peakSeverity = useMemo(() => {
    if (sosLogs.length === 0) return activeSosCrisis ? 4 : 0;
    return Math.max(...sosLogs.map((l) => l.severity));
  }, [sosLogs, activeSosCrisis]);

  const currentSeverity = useMemo(() => {
    if (!activeSosCrisis) return 0;
    const latest = sosLogs[0];
    return latest ? latest.severity : 3;
  }, [activeSosCrisis, sosLogs]);

  const visibleCrisisTypes = useMemo(
    () => CRISIS_TYPES.filter((c) => c.zones.includes(targetZone)),
    [targetZone]
  );

  async function handleSubmitTriage(e: React.FormEvent) {
    e.preventDefault();
    if (triageBusy) return;
    setTriageBusy(true);
    try {
      const crisisDef = CRISIS_TYPES.find((c) => c.id === crisisTypeId);
      const res = await fetch('/api/avenca/sos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetZone,
          crisisTypeId,
          reason: crisisDef?.label ?? 'Barreira sensibilizada',
          severity,
          symptoms,
          whatHappened: whatHappened.trim(),
          durationLabel: durationLabel.trim(),
          note: note.trim(),
          activateSos: true,
        }),
      });
      if (!res.ok) {
        onNotify('Erro ao registrar Triagem SOS.', 'alert');
        return;
      }
      setTriageOpen(false);
      setWhatHappened('');
      setNote('');
      setSymptoms([]);
      onNotify('Modo SOS ativado com Blindagem Clínica imediata.');
      await Promise.all([onRefresh(), loadSosHistory(1)]);
    } catch {
      onNotify('Sem conexão ao registrar Triagem SOS.', 'alert');
    } finally {
      setTriageBusy(false);
    }
  }

  async function handleResolveSos() {
    try {
      const res = await fetch('/api/avenca/sos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resolve' }),
      });
      if (res.ok) {
        onNotify('Modo SOS encerrado. Ativos liberados gradualmente.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao encerrar Modo SOS.', 'alert');
    }
  }

  async function handleUpdateZone(zone: FaceZoneKey, nextState: FaceZoneState) {
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          faceZones: { [zone]: nextState },
        }),
      });
      if (res.ok) {
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao atualizar zona facial.', 'alert');
    }
  }

  async function handleToggleShavedToday() {
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shavedToday: !postShaveLockActive }),
      });
      if (res.ok) {
        onNotify(
          !postShaveLockActive
            ? 'Zonal Lock Pós-Lâmina (24h) ativado.'
            : 'Zonal Lock Pós-Lâmina liberado.'
        );
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao atualizar pós-lâmina.', 'alert');
    }
  }

  async function handleSaveEventPrep(e: React.FormEvent) {
    e.preventDefault();
    if (evBusy) return;
    setEvBusy(true);
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventPrep: {
            active: evActive,
            eventTitle: evTitle.trim(),
            eventDate: evDate,
            focusNote: evFocus.trim(),
          },
        }),
      });
      if (res.ok) {
        setEventOpen(false);
        onNotify(evActive ? 'Preparação para Evento salva.' : 'Preparação para Evento desativada.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao salvar Preparação para Evento.', 'alert');
    } finally {
      setEvBusy(false);
    }
  }

  return (
    <div className={styles.stack}>
      {/* Active SOS Banner */}
      {activeSosCrisis ? (
        <div className={`${styles.guardBanner} ${styles.guardBannerAlert}`}>
          <ShieldAlert size={18} strokeWidth={2} aria-hidden="true" />
          <div className={styles.stack} style={{ flex: 1 }}>
            <strong>
              Modo SOS Ativo ({activeSosCrisis.targetZone === 'body' ? 'Corpo' : 'Rosto'}) · Dia{' '}
              {activeSosCrisis.dayCurrent}/{activeSosCrisis.dayTotal}
            </strong>
            <span>{activeSosCrisis.reason}</span>
            <div className={styles.rowGap2}>
              <Button size="sm" variant="secondary" onClick={() => setTriageOpen(true)}>
                Atualizar sintoma
              </Button>
              <Button size="sm" variant="primary" onClick={() => void handleResolveSos()}>
                <CheckCircle2 size={14} />
                <span>Encerrar SOS</span>
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <Card compact>
          <div className={styles.rowBetween}>
            <div className={styles.stepCopy}>
              <strong className={styles.stepTitle}>Barreira em Estado Normal</strong>
              <span className={styles.stepMeta}>
                Sentiu ardência, reação ou pós-sol forte? Abra a Triagem Rápida.
              </span>
            </div>
            <Button size="sm" variant="primary" onClick={() => setTriageOpen(true)}>
              <ShieldAlert size={14} />
              <span>Triagem SOS</span>
            </Button>
          </div>
        </Card>
      )}

      {/* Event Prep Banner */}
      <Card compact>
        <div className={styles.rowBetween}>
          <div className={styles.stepCopy}>
            <span className={styles.stepTitle}>
              <Calendar size={14} style={{ display: 'inline', marginRight: 6 }} />
              Preparação para Evento
            </span>
            <span className={styles.stepMeta}>{eventEval.statusLabel}</span>
            {eventEval.focusNote ? (
              <span className={styles.stepNote}>{eventEval.focusNote}</span>
            ) : null}
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setEvActive(Boolean(profile.eventPrep?.active));
              setEvTitle(profile.eventPrep?.eventTitle ?? '');
              setEvDate(profile.eventPrep?.eventDate ?? logicalToday);
              setEvFocus(profile.eventPrep?.focusNote ?? '');
              setEventOpen(true);
            }}
          >
            {eventEval.active ? 'Editar Evento' : 'Agendar Evento'}
          </Button>
        </div>
      </Card>

      <div className={styles.layoutGrid}>
        {/* Interactive Face Map */}
        <Card compact>
          <div className={styles.stack}>
            <div>
              <strong className={styles.stepTitle}>Mapa Facial Interativo (7 Zonas)</strong>
              <p className={styles.stepMeta}>
                Toque ou use Tab + Enter nas zonas para alternar Estável · Pós-lâmina · Foliculite · Ressecada.
              </p>
            </div>
            <InteractiveFaceMap
              faceZones={profile.faceZones}
              postShaveLockActive={postShaveLockActive}
              onUpdateZone={handleUpdateZone}
              onToggleShavedToday={handleToggleShavedToday}
            />
          </div>
        </Card>

        {/* Tira-Teima Comparator */}
        <Card compact>
          <div className={styles.stack}>
            <div>
              <strong className={styles.stepTitle}>Comparador &ldquo;Tira-Teima&rdquo;</strong>
              <p className={styles.stepMeta}>
                Evolução visual entre o pico de crise registrado e o estado de hoje.
              </p>
            </div>
            <div className={styles.comparatorGrid}>
              <div className={styles.comparatorPane}>
                <span className={styles.badgeAlert}>Pico da crise ({peakSeverity}/5)</span>
                {(activeSosCrisis?.targetZone ?? sosLogs[0]?.targetZone) === 'body' ? (
                  <ClinicalBodySvg severity={peakSeverity} size={86} />
                ) : (
                  <ClinicalFaceSvg severity={peakSeverity} size={86} />
                )}
              </div>
              <div className={styles.comparatorPane}>
                <span className={currentSeverity === 0 ? styles.badgeOk : styles.badgeWarn}>
                  Hoje ({currentSeverity}/5)
                </span>
                {(activeSosCrisis?.targetZone ?? sosLogs[0]?.targetZone) === 'body' ? (
                  <ClinicalBodySvg severity={currentSeverity} size={86} />
                ) : (
                  <ClinicalFaceSvg severity={currentSeverity} size={86} />
                )}
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Paginated OS History (10 per page) */}
      <Card compact>
        <div className={styles.stack}>
          <div className={styles.rowBetween}>
            <div>
              <strong className={styles.stepTitle}>Histórico de OS (Ocorrências SOS)</strong>
              <p className={styles.stepMeta}>{totalLogs} registro(s) clínico(s)</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setTriageOpen(true)}>
              + Nova Triagem
            </Button>
          </div>

          {loadingLogs ? (
            <p className={styles.statusNote}>Carregando histórico SOS...</p>
          ) : sosLogs.length === 0 ? (
            <EmptyState
              title="Nenhuma ocorrência SOS registrada"
              description="Quando registrar uma crise na Triagem Rápida, o resumo clínico ficará salvo aqui."
            />
          ) : (
            <>
              <div className={styles.stepList}>
                {sosLogs.map((log) => (
                  <div key={log.id} className={styles.turnoRow}>
                    <div className={styles.stepCopy}>
                      <span className={styles.stepTitle}>
                        {log.targetZone === 'body' ? 'Corpo' : 'Rosto'} · Severidade {log.severity}/5
                      </span>
                      <span className={styles.stepMeta}>
                        {log.createdAt.slice(0, 10)} · {log.durationLabel || 'Registro pontual'}
                        {log.symptoms.length > 0 ? ` · ${log.symptoms.slice(0, 2).join(', ')}` : ''}
                      </span>
                      {log.whatHappened ? (
                        <span className={styles.stepNote}>{log.whatHappened}</span>
                      ) : null}
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setSelectedLog(log)}>
                      <FileText size={14} />
                      <span>Detalhes</span>
                    </Button>
                  </div>
                ))}
              </div>

              {totalPages > 1 ? (
                <div className={styles.rowBetween}>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() => void loadSosHistory(page - 1)}
                  >
                    <ChevronLeft size={14} />
                    <span>Anterior</span>
                  </Button>
                  <span className={styles.stepMeta}>
                    Página {page} de {totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page >= totalPages}
                    onClick={() => void loadSosHistory(page + 1)}
                  >
                    <span>Próxima</span>
                    <ChevronRight size={14} />
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </Card>

      {/* Triagem Rápida Modal */}
      <Sheet open={triageOpen} onClose={() => setTriageOpen(false)} title="Triagem Rápida SOS">
        <form onSubmit={(e) => void handleSubmitTriage(e)} className={styles.stack}>
          <div className={styles.segmented}>
            <button
              type="button"
              className={`${styles.segBtn} ${targetZone === 'face' ? styles.segActive : ''}`}
              onClick={() => setTargetZone('face')}
            >
              Rosto
            </button>
            <button
              type="button"
              className={`${styles.segBtn} ${targetZone === 'body' ? styles.segActive : ''}`}
              onClick={() => setTargetZone('body')}
            >
              Corpo
            </button>
          </div>

          <Select
            id="sos-type"
            label="Tipo de crise (7 protocolos)"
            value={crisisTypeId}
            onChange={(e) => setCrisisTypeId(e.target.value as CrisisTypeId)}
          >
            {visibleCrisisTypes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>

          <div>
            <span className={styles.fieldLabel}>Severidade ({severity}/5)</span>
            <div className={styles.chipStrip}>
              {[1, 2, 3, 4, 5].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={`${styles.dayChip} ${severity === lvl ? styles.dayChipActive : ''}`}
                  onClick={() => setSeverity(lvl)}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className={styles.fieldLabel}>Sintomas observados</span>
            <div className={styles.chipStrip}>
              {SYMPTOM_OPTIONS.map((sym) => {
                const active = symptoms.includes(sym);
                return (
                  <button
                    key={sym}
                    type="button"
                    className={`${styles.chip} ${active ? styles.chipActive : ''}`}
                    onClick={() =>
                      setSymptoms((prev) =>
                        prev.includes(sym) ? prev.filter((x) => x !== sym) : [...prev, sym]
                      )
                    }
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>

          <Input
            id="sos-duration"
            label="Duração"
            placeholder="Ex.: Começou ontem à noite"
            value={durationLabel}
            onChange={(e) => setDurationLabel(e.target.value)}
          />

          <Input
            id="sos-what"
            label="O que aconteceu?"
            placeholder="Ex.: Apliquei ácido após banho muito quente"
            value={whatHappened}
            onChange={(e) => setWhatHappened(e.target.value)}
          />

          <Textarea
            id="sos-note"
            label="Relato adicional (opc.)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          <Button type="submit" variant="primary" fullWidth disabled={triageBusy}>
            {triageBusy ? 'Ativando Blindagem...' : 'Registrar & Ativar Modo SOS'}
          </Button>
        </form>
      </Sheet>

      {/* Event Prep Modal */}
      <Sheet
        open={eventOpen}
        onClose={() => setEventOpen(false)}
        title="Preparação para Evento"
      >
        <form onSubmit={(e) => void handleSaveEventPrep(e)} className={styles.stack}>
          <Toggle
            checked={evActive}
            onChange={setEvActive}
            label="Ativar contagem regressiva de Evento"
            description="Quando faltar 5 dias ou menos, ativos Nível 3 são suspensos automaticamente."
          />
          <Input
            id="ev-title"
            label="Nome do evento"
            placeholder="Ex.: Casamento, Viagem, Fotos"
            value={evTitle}
            onChange={(e) => setEvTitle(e.target.value)}
          />
          <Input
            id="ev-date"
            type="date"
            label="Data do evento"
            value={evDate}
            onChange={(e) => setEvDate(e.target.value)}
          />
          <Input
            id="ev-focus"
            label="Foco (opc.)"
            placeholder="Ex.: Pele calma e hidratada sem descamação"
            value={evFocus}
            onChange={(e) => setEvFocus(e.target.value)}
          />
          <Button type="submit" variant="primary" fullWidth disabled={evBusy}>
            {evBusy ? 'Salvando...' : 'Salvar Evento'}
          </Button>
        </form>
      </Sheet>

      {/* OS Clinical Detail Sheet */}
      <Sheet
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Resumo Clínico da Ocorrência"
      >
        {selectedLog ? (
          <div className={styles.stack}>
            <div className={styles.rowBetween}>
              <span className={styles.badgeAlert}>Severidade {selectedLog.severity}/5</span>
              <span className={styles.badgeNeutral}>
                {selectedLog.targetZone === 'body' ? 'Corpo' : 'Rosto'} ·{' '}
                {selectedLog.createdAt.slice(0, 10)}
              </span>
            </div>
            {selectedLog.whatHappened ? (
              <p className={styles.statusNote}>
                <strong>Gatilho:</strong> {selectedLog.whatHappened}
              </p>
            ) : null}
            {selectedLog.symptoms.length > 0 ? (
              <p className={styles.statusNote}>
                <strong>Sintomas:</strong> {selectedLog.symptoms.join(', ')}
              </p>
            ) : null}
            {typeof selectedLog.clinicalPayload?.guidance === 'string' ? (
              <div className={`${styles.guardBanner} ${styles.guardBannerOk}`}>
                <Sparkles size={15} />
                <span>{selectedLog.clinicalPayload.guidance}</span>
              </div>
            ) : null}
            {Array.isArray(selectedLog.clinicalPayload?.extractedTags) ? (
              <div className={styles.chipStrip}>
                {(selectedLog.clinicalPayload.extractedTags as string[]).map((tag) => (
                  <span key={tag} className={styles.tagPill}>
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
            {selectedLog.note ? (
              <p className={styles.statusNote}>
                <strong>Relato:</strong> {selectedLog.note}
              </p>
            ) : null}
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
