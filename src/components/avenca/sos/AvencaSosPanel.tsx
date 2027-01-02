'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Droplets,
  Flame,
  Scissors,
  ShieldAlert,
  Sparkles,
  Sun,
} from 'lucide-react';
import { isPostShaveLockActive, isStrongOrAcidProduct } from '@/core/avenca/clinicalEngine';
import { evaluateEventPrep, type CrisisTypeId } from '@/core/avenca/clinicalTriage';
import type {
  AvencaProductFull,
  AvencaProfileState,
  AvencaSosCrisis,
  AvencaSosLog,
  FaceZoneKey,
  FaceZoneState,
} from '@/core/avenca/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Textarea } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { InteractiveFaceMap } from './InteractiveFaceMap';
import styles from '../Avenca.module.scss';

interface QuickSosOption {
  id: CrisisTypeId;
  title: string;
  description: string;
  icon: 'sparkles' | 'flame' | 'droplets' | 'sun' | 'scissors' | 'alert';
}

const QUICK_SOS_OPTIONS: readonly QuickSosOption[] = [
  {
    id: 'acne_foliculite',
    title: 'Espinhas / Cravos',
    description: 'Cravos, espinhas inflamadas ou foliculite.',
    icon: 'sparkles',
  },
  {
    id: 'barreira_sensibilizada',
    title: 'Pele irritada ou ardendo',
    description: 'Pinicação, sensibilidade ao aplicar ou desconforto.',
    icon: 'flame',
  },
  {
    id: 'ressecamento_severo',
    title: 'Ressecamento / descamando',
    description: 'Repuxamento, pele áspera ou descamando.',
    icon: 'droplets',
  },
  {
    id: 'queimadura_solar',
    title: 'Vermelhidão / excesso de sol',
    description: 'Calor local, ardência ou pós-sol forte.',
    icon: 'sun',
  },
  {
    id: 'irritacao_pos_lamina',
    title: 'Irritação pós-lâmina',
    description: 'Atrito após barba ou depilação.',
    icon: 'scissors',
  },
  {
    id: 'reacao_alergica',
    title: 'Outro incômodo',
    description: 'Coceira, reação inesperada ou outro desconforto.',
    icon: 'alert',
  },
];

const SEVERITY_CHOICES: readonly { value: number; label: string }[] = [
  { value: 2, label: 'Leve' },
  { value: 3, label: 'Moderada' },
  { value: 5, label: 'Forte' },
];

function formatSeverityLabel(value: number): string {
  if (value >= 4) return 'Forte';
  if (value <= 2) return 'Leve';
  return 'Moderada';
}

function SosIcon({ kind }: { kind: QuickSosOption['icon'] }) {
  const props = { size: 18, strokeWidth: 1.8, 'aria-hidden': true as const };
  switch (kind) {
    case 'sparkles':
      return <Sparkles {...props} />;
    case 'flame':
      return <Flame {...props} />;
    case 'droplets':
      return <Droplets {...props} />;
    case 'sun':
      return <Sun {...props} />;
    case 'scissors':
      return <Scissors {...props} />;
    case 'alert':
    default:
      return <ShieldAlert {...props} />;
  }
}

export interface AvencaSosPanelProps {
  profile: AvencaProfileState;
  products?: AvencaProductFull[];
  activeSosCrisis: AvencaSosCrisis | null;
  logicalToday: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

export function AvencaSosPanel({
  profile,
  products = [],
  activeSosCrisis,
  logicalToday,
  onRefresh,
  onNotify,
}: AvencaSosPanelProps) {
  const [sosLogs, setSosLogs] = useState<AvencaSosLog[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingLogs, setLoadingLogs] = useState(true);

  // Quick 1-2 tap activation
  const [selectedOption, setSelectedOption] = useState<QuickSosOption | null>(null);
  const [severity, setSeverity] = useState<number>(3);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Optional collapsed Face Map
  const [faceMapOpen, setFaceMapOpen] = useState(false);

  // Simplified Event Prep modal
  const [eventOpen, setEventOpen] = useState(false);
  const [evActive, setEvActive] = useState(Boolean(profile.eventPrep?.active));
  const [evTitle, setEvTitle] = useState(profile.eventPrep?.eventTitle ?? '');
  const [evDate, setEvDate] = useState(profile.eventPrep?.eventDate ?? '');
  const [evFocus, setEvFocus] = useState(profile.eventPrep?.focusNote ?? '');
  const [evBusy, setEvBusy] = useState(false);

  const loadSosHistory = useCallback(async (targetPage: number) => {
    setLoadingLogs(true);
    try {
      const res = await fetch(`/api/avenca/sos?page=${targetPage}&limit=6`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        ok: boolean;
        logs?: AvencaSosLog[];
        page?: number;
        totalPages?: number;
      };
      if (res.ok && json.ok) {
        setSosLogs(json.logs ?? []);
        setPage(json.page ?? targetPage);
        setTotalPages(json.totalPages ?? 1);
      }
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    void loadSosHistory(1);
  }, [loadSosHistory]);

  const pausedProducts = useMemo(
    () =>
      products.filter(
        (p) => p.status !== 'archived' && !p.quarantined && isStrongOrAcidProduct(p)
      ),
    [products]
  );

  const eventEval = useMemo(
    () => evaluateEventPrep(profile.eventPrep, logicalToday),
    [profile.eventPrep, logicalToday]
  );

  const eventCountdownText = useMemo(() => {
    if (!eventEval.active || eventEval.daysUntil === null) {
      return 'Agende um evento para pausar ácidos automaticamente nos últimos 5 dias.';
    }
    if (eventEval.daysUntil < 0) {
      return `${eventEval.eventTitle} já passou.`;
    }
    if (eventEval.daysUntil === 0) {
      return `${eventEval.eventTitle} é hoje.`;
    }
    if (eventEval.daysUntil === 1) {
      return `Falta 1 dia para ${eventEval.eventTitle}.`;
    }
    return `Faltam ${eventEval.daysUntil} dias para ${eventEval.eventTitle}.`;
  }, [eventEval]);

  const postShaveLockActive = useMemo(
    () => isPostShaveLockActive(profile.faceZones, profile.shavedAt),
    [profile.faceZones, profile.shavedAt]
  );

  async function handleActivateCareMode(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOption || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/avenca/sos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetZone: 'face',
          crisisTypeId: selectedOption.id,
          reason: selectedOption.title,
          severity,
          symptoms: [selectedOption.title],
          whatHappened: note.trim(),
          durationLabel: 'Hoje',
          note: note.trim(),
          activateSos: true,
        }),
      });
      if (!res.ok) {
        onNotify('Erro ao ativar modo cuidado.', 'alert');
        return;
      }
      setSelectedOption(null);
      setNote('');
      setSeverity(3);
      onNotify('Modo cuidado ativado. Ativos fortes foram pausados hoje.');
      await Promise.all([onRefresh(), loadSosHistory(1)]);
    } catch {
      onNotify('Sem conexão ao ativar modo cuidado.', 'alert');
    } finally {
      setSubmitting(false);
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
        onNotify('Modo cuidado encerrado. Seus produtos voltaram à rotina normal.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao encerrar modo cuidado.', 'alert');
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
      onNotify('Erro ao atualizar região do rosto.', 'alert');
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
            ? 'Proteção pós-lâmina (24h) ativada.'
            : 'Proteção pós-lâmina encerrada.'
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
        onNotify(evActive ? 'Preparação para evento salva.' : 'Preparação para evento removida.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao salvar evento.', 'alert');
    } finally {
      setEvBusy(false);
    }
  }

  return (
    <div className={styles.stack}>
      {/* Single clear active care banner */}
      {activeSosCrisis ? (
        <div className={`${styles.guardBanner} ${styles.guardBannerAlert}`}>
          <ShieldAlert size={18} strokeWidth={2} aria-hidden="true" />
          <div className={styles.stack} style={{ flex: 1, gap: 6 }}>
            <strong>Modo cuidado ativo · {activeSosCrisis.reason}</strong>
            <span className={styles.stepMeta}>
              {pausedProducts.length > 0
                ? `Pausados hoje para proteger sua pele: ${pausedProducts
                    .map((p) => p.name)
                    .slice(0, 4)
                    .join(', ')}${pausedProducts.length > 4 ? ` e mais ${pausedProducts.length - 4}` : ''}.`
                : 'Ácidos e ativos fortes estão pausados hoje. Priorize limpeza suave, hidratação e protetor solar.'}
            </span>
            <div className={styles.rowGap2}>
              <Button size="sm" variant="primary" onClick={() => void handleResolveSos()}>
                <CheckCircle2 size={14} />
                <span>Encerrar modo cuidado</span>
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 6 Everyday Problem Cards */}
      <Card compact>
        <div className={styles.stack}>
          <div>
            <strong className={styles.stepTitle}>O que está acontecendo com sua pele?</strong>
            <p className={styles.stepMeta}>
              Toque em uma opção para pausar ativos fortes e deixar sua rotina mais suave.
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 'var(--space-2)',
            }}
          >
            {QUICK_SOS_OPTIONS.map((opt) => {
              const selected = selectedOption?.id === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSelectedOption(opt);
                    setSeverity(3);
                    setNote('');
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 6,
                    padding: 'var(--space-3)',
                    borderRadius: 'var(--radius-md)',
                    border: `var(--border-width) solid ${
                      selected ? 'var(--brand-primary)' : 'var(--border)'
                    }`,
                    backgroundColor: selected ? 'var(--brand-primary-soft)' : 'var(--bg-subtle)',
                    color: 'var(--text-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <SosIcon kind={opt.icon} />
                  <strong style={{ fontSize: 'var(--text-sm)' }}>{opt.title}</strong>
                  <span className={styles.stepMeta}>{opt.description}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Simplified Event Prep Card */}
      <Card compact>
        <div className={styles.rowBetween}>
          <div className={styles.stepCopy}>
            <span className={styles.stepTitle}>
              <Calendar size={14} style={{ display: 'inline', marginRight: 6 }} />
              Preparação para Evento
            </span>
            <span className={styles.stepMeta}>{eventCountdownText}</span>
            {eventEval.clinicalShieldActive ? (
              <span className={styles.badgeWarn}>
                Últimos 5 dias: ácidos e ativos fortes pausados para evitar descamação.
              </span>
            ) : null}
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
            {eventEval.active ? 'Editar' : 'Agendar'}
          </Button>
        </div>
      </Card>

      {/* Optional Collapsed Face Map */}
      <Card compact>
        <div className={styles.stack}>
          <button
            type="button"
            className={styles.rowBetween}
            style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
            onClick={() => setFaceMapOpen((prev) => !prev)}
            aria-expanded={faceMapOpen}
          >
            <strong className={styles.stepTitle}>
              Marcar regiões específicas do rosto (opcional)
            </strong>
            {faceMapOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          {faceMapOpen ? (
            <InteractiveFaceMap
              faceZones={profile.faceZones}
              postShaveLockActive={postShaveLockActive}
              onUpdateZone={handleUpdateZone}
              onToggleShavedToday={handleToggleShavedToday}
            />
          ) : null}
        </div>
      </Card>

      {/* Compact History */}
      <Card compact>
        <div className={styles.stack}>
          <strong className={styles.stepTitle}>Histórico recente</strong>

          {loadingLogs ? (
            <p className={styles.statusNote}>Carregando...</p>
          ) : sosLogs.length === 0 ? (
            <EmptyState
              title="Nenhum cuidado registrado"
              description="Quando ativar um cuidado acima, ele ficará salvo aqui de forma simples."
            />
          ) : (
            <>
              <div className={styles.stepList}>
                {sosLogs.map((log) => (
                  <div key={log.id} className={styles.turnoRow}>
                    <div className={styles.stepCopy}>
                      <span className={styles.stepTitle}>
                        {log.symptoms[0] || 'Cuidado de pele'} · {formatSeverityLabel(log.severity)}
                      </span>
                      <span className={styles.stepMeta}>
                        {log.createdAt.slice(0, 10)}
                        {log.note ? ` · ${log.note}` : ''}
                      </span>
                    </div>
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
                    {page} / {totalPages}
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

      {/* 1-2 Tap Confirm Sheet */}
      <Sheet
        open={selectedOption !== null}
        onClose={() => setSelectedOption(null)}
        title={selectedOption?.title ?? 'Ativar modo cuidado'}
      >
        <form onSubmit={(e) => void handleActivateCareMode(e)} className={styles.stack}>
          <p className={styles.stepMeta}>{selectedOption?.description}</p>

          <div>
            <span className={styles.fieldLabel}>Intensidade</span>
            <div className={styles.segmented} role="radiogroup" aria-label="Intensidade">
              {SEVERITY_CHOICES.map((ch) => (
                <button
                  key={ch.value}
                  type="button"
                  role="radio"
                  aria-checked={severity === ch.value}
                  className={`${styles.segBtn} ${severity === ch.value ? styles.segActive : ''}`}
                  onClick={() => setSeverity(ch.value)}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          </div>

          <Textarea
            id="sos-quick-note"
            label="Observação (opcional)"
            placeholder="Ex.: Começou depois do banho ou de um produto novo..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          <Button type="submit" variant="primary" fullWidth disabled={submitting}>
            {submitting ? 'Ativando...' : 'Ativar modo cuidado'}
          </Button>
        </form>
      </Sheet>

      {/* Simplified Event Prep Sheet */}
      <Sheet
        open={eventOpen}
        onClose={() => setEventOpen(false)}
        title="Preparação para Evento"
      >
        <form onSubmit={(e) => void handleSaveEventPrep(e)} className={styles.stack}>
          <Toggle
            checked={evActive}
            onChange={setEvActive}
            label="Ativar contagem para evento"
            description="Nos últimos 5 dias, ácidos e ativos fortes são pausados para evitar descamação."
          />
          <Input
            id="ev-title"
            label="Nome do evento"
            placeholder="Ex.: Casamento, viagem, fotos"
            value={evTitle}
            onChange={(e) => setEvTitle(e.target.value)}
            required={evActive}
          />
          <Input
            id="ev-date"
            type="date"
            label="Data"
            value={evDate}
            onChange={(e) => setEvDate(e.target.value)}
            required={evActive}
          />
          <Textarea
            id="ev-focus"
            label="Observação (opcional)"
            placeholder="Ex.: Quero a pele bem hidratada e sem irritação."
            value={evFocus}
            onChange={(e) => setEvFocus(e.target.value)}
          />
          <Button type="submit" variant="primary" fullWidth disabled={evBusy}>
            {evBusy ? 'Salvando...' : 'Salvar evento'}
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
