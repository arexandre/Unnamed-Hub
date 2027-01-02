'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Droplets,
  Moon,
  Play,
  Plus,
  Scissors,
  Settings2,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  extractCanonicalActivesFromText,
  findActiveIngredient,
} from '@/core/avenca/activesCompendium';
import { computePendingForms } from '@/core/avenca/assessmentsEngine';
import {
  buildRoutineForSession,
  getGuardianPersona,
  getPlantStage,
  PLANT_STAGE_META,
  SPF_MAX_DAILY,
} from '@/core/avenca/clinicalEngine';
import { buildLabNotifications } from '@/core/avenca/labNotifications';
import { AVENCA_NAV_ITEMS, avencaHref } from '@/core/avenca/navigation';
import type {
  AvencaOverviewFullResponse,
  AvencaSubview,
  PlantStage as PlantStageKey,
} from '@/core/avenca/types';
import {
  ALL_WEEKDAYS,
  AVENCA_WEEKDAYS,
  formatDaysOfWeekShort,
  getAvencaCategoryLabel,
  type AvencaShift,
} from '@/core/sprint4/avenca';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { ActiveInfoSheet } from './ActiveInfoSheet';
import { AvencaBancadaPanel } from './AvencaBancadaPanel';
import { AvencaFriendsPanel } from './AvencaFriendsPanel';
import { AvencaPlaylistsPanel } from './AvencaPlaylistsPanel';
import { AvencaRoutinePlayer } from './AvencaRoutinePlayer';
import { AvencaStatsPanel } from './AvencaStatsPanel';
import { PlantStage } from './PlantStage';
import { ProductBottle } from './ProductBottle';
import { ProfilePanel } from './profile/ProfilePanel';
import { AvencaSosPanel } from './sos/AvencaSosPanel';
import styles from './Avenca.module.scss';

const PULSE_TRIGGERS = [
  'Banho muito quente',
  'Sol intenso / UV alto',
  'Ar-condicionado seco',
  'Noite mal dormida',
  'Lâmina / Barba hoje',
  'Estresse elevado',
];

export interface AvencaWorkspaceProps {
  basePath?: string;
  activeSubview?: AvencaSubview;
  initialOpenPlayer?: boolean;
}

export function AvencaWorkspace({
  basePath = '/avenca',
  activeSubview = 'hoje',
  initialOpenPlayer = false,
}: AvencaWorkspaceProps) {
  const router = useRouter();
  const { dataVersion, notifyDataChanged, refreshProgress, showUndoToast } = useSession();

  const [data, setData] = useState<AvencaOverviewFullResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [shift, setShift] = useState<AvencaShift>(() => getGuardianPersona(new Date()).shift);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'alert'>('ok');

  // Overlays & Modals
  const [playerOpen, setPlayerOpen] = useState(initialOpenPlayer || activeSubview === 'rotina');
  const [watering, setWatering] = useState(false);
  const [activeInfoOpen, setActiveInfoOpen] = useState(false);
  const [activeInfoId, setActiveInfoId] = useState<string | null>(null);
  const [plantSheetOpen, setPlantSheetOpen] = useState(false);
  const [pulseSheetOpen, setPulseSheetOpen] = useState(false);
  const [turnsSheetOpen, setTurnsSheetOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // Pulse form
  const [pulseSensory, setPulseSensory] = useState<
    'equilibrada' | 'sede_extrema' | 'pico_oleo' | 'sos'
  >('equilibrada');
  const [pulseTriggers, setPulseTriggers] = useState<string[]>([]);
  const [pulseNote, setPulseNote] = useState('');
  const [pulseBusy, setPulseBusy] = useState(false);

  // Routine steps manager drawer
  const [stepProductId, setStepProductId] = useState('');
  const [stepDays, setStepDays] = useState<number[]>([...ALL_WEEKDAYS]);
  const [stepWait, setStepWait] = useState('0');
  const [stepInstruction, setStepInstruction] = useState('');

  const [busyAction, setBusyAction] = useState(false);

  const show = useCallback((msg: string, tone: 'ok' | 'alert' = 'ok') => {
    setFeedback(msg);
    setFeedbackTone(tone);
    window.setTimeout(() => setFeedback(''), 3500);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch('/api/avenca', { cache: 'no-store' });
      const json = (await res.json()) as AvencaOverviewFullResponse & { error?: string };
      if (res.ok && json.ok) {
        setData(json);
        const eligible = json.products.filter((p) => p.status !== 'archived' && !p.quarantined);
        if (!stepProductId && eligible[0]) {
          setStepProductId(eligible[0].id);
        }
      }
    } catch {
      show('Sem conexão ao carregar a Avenca.', 'alert');
    } finally {
      setLoading(false);
    }
  }, [show, stepProductId]);

  useEffect(() => {
    void loadData();
  }, [loadData, dataVersion]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('player') === '1' || activeSubview === 'rotina') {
      setPlayerOpen(true);
    }
  }, [activeSubview]);

  const persona = useMemo(() => getGuardianPersona(new Date()), []);
  const profile = data?.profile ?? null;
  const products = data?.products ?? [];
  const playlists = data?.playlists ?? [];

  const activePlaylist = useMemo(() => {
    if (!profile?.activePlaylistId) return null;
    return playlists.find((pl) => pl.id === profile.activePlaylistId) ?? null;
  }, [playlists, profile?.activePlaylistId]);

  const routineSession = useMemo(() => {
    if (!data || !profile) return null;
    return buildRoutineForSession({
      shift,
      products,
      activePlaylist,
      todayCustomProductIds: profile.todayCustomProductIds,
      routineSteps: data.steps,
      todayWeekday: data.todayWeekday,
      sosCrisis: data.activeSosCrisis,
      eventPrep: profile.eventPrep,
      faceZones: profile.faceZones,
      shavedAt: profile.shavedAt,
      today: data.logicalToday,
    });
  }, [data, profile, shift, products, activePlaylist]);

  const plantStageKey: PlantStageKey = useMemo(() => {
    if (!profile) return 'seed';
    return getPlantStage(profile.plantGrowthDays, profile.thirsty);
  }, [profile]);

  const triggerWateringAnimation = useCallback(() => {
    setWatering(true);
    window.setTimeout(() => setWatering(false), 1950);
  }, []);

  async function handleUnassistedCheckin(targetShift: AvencaShift) {
    if (!data || busyAction) return;
    setBusyAction(true);
    try {
      const res = await fetch('/api/avenca/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessDate: data.logicalToday,
          shift: targetShift,
          mode: 'unassisted',
          completedStepIds: [],
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        clientEventId?: string;
        eventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        show(json.error ?? 'Erro ao registrar check-in.', 'alert');
        return;
      }
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: targetShift === 'manha' ? 'Avenca · Manhã' : 'Avenca · Noite',
          moduleId: 'avenca',
          queued: false,
        });
      }
      show(`Check-in 1 toque (${targetShift === 'manha' ? 'Manhã' : 'Noite'}) salvo!`);
      triggerWateringAnimation();
      notifyDataChanged();
      void refreshProgress();
      await loadData();
    } catch {
      show('Sem conexão ao salvar check-in.', 'alert');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleUndoShiftLog(logId: string) {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const res = await fetch(`/api/avenca/logs/${encodeURIComponent(logId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        show('Registro do turno desfeito.');
        notifyDataChanged();
        void refreshProgress();
        await loadData();
      }
    } catch {
      show('Erro ao desfazer registro.', 'alert');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSpfBoost() {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'spf_boost' }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        limitReached?: boolean;
        pointsAwarded?: number;
        spfCountToday?: number;
      };
      if (res.ok && json.ok) {
        if (json.limitReached) {
          show(`Meta de ${SPF_MAX_DAILY}/${SPF_MAX_DAILY} reforços FPS já concluída hoje.`);
        } else {
          show(`Reforço FPS ${json.spfCountToday}/${SPF_MAX_DAILY} (+${json.pointsAwarded} pts)!`);
          triggerWateringAnimation();
        }
        await loadData();
      }
    } catch {
      show('Erro ao registrar Reforço FPS.', 'alert');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleShavedToday() {
    if (!routineSession || busyAction) return;
    setBusyAction(true);
    try {
      const nextVal = !routineSession.postShaveLockActive;
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shavedToday: nextVal }),
      });
      if (res.ok) {
        show(
          nextVal
            ? 'Zonal Lock Pós-Lâmina (24h) ativado para o queixo.'
            : 'Zonal Lock Pós-Lâmina liberado.'
        );
        await loadData();
      }
    } catch {
      show('Erro ao atualizar Zonal Lock.', 'alert');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSelectPlaylist(playlistId: string | null) {
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activePlaylistId: playlistId }),
      });
      if (res.ok) {
        await loadData();
      }
    } catch {
      show('Erro ao trocar playlist ativa.', 'alert');
    }
  }

  async function handleSubmitPulse(e: React.FormEvent) {
    e.preventDefault();
    if (pulseBusy) return;
    setPulseBusy(true);
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'pulse',
          sensoryState: pulseSensory,
          triggers: pulseTriggers,
          pulseNote: pulseNote.trim(),
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        pointsAwarded?: number;
        insight?: string;
      };
      if (res.ok && json.ok) {
        setPulseSheetOpen(false);
        setPulseNote('');
        show(
          json.pointsAwarded
            ? `Pulso registrado (+${json.pointsAwarded} pts): ${json.insight ?? ''}`
            : `Pulso atualizado: ${json.insight ?? ''}`
        );
        await loadData();
      }
    } catch {
      show('Sem conexão ao registrar Pulso.', 'alert');
    } finally {
      setPulseBusy(false);
    }
  }

  async function handleAddRoutineStep(e: React.FormEvent) {
    e.preventDefault();
    if (!stepProductId) return;
    try {
      const res = await fetch('/api/avenca/steps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: stepProductId,
          shift,
          daysOfWeek: stepDays,
          waitSeconds: Math.max(0, Math.round(Number(stepWait) || 0)),
          instruction: stepInstruction.trim(),
        }),
      });
      if (res.ok) {
        setStepInstruction('');
        setStepWait('0');
        show('Etapa adicionada ao turno.');
        await loadData();
      }
    } catch {
      show('Erro ao salvar etapa.', 'alert');
    }
  }

  async function handleReorderStep(stepId: string, direction: 'up' | 'down') {
    await fetch(`/api/avenca/steps/${encodeURIComponent(stepId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ direction }),
    }).catch(() => null);
    await loadData();
  }

  async function handleDeleteStep(stepId: string) {
    await fetch(`/api/avenca/steps/${encodeURIComponent(stepId)}`, {
      method: 'DELETE',
    }).catch(() => null);
    await loadData();
  }

  const eligibleBenchProducts = useMemo(
    () => products.filter((p) => p.status !== 'archived' && !p.quarantined),
    [products]
  );

  const shiftStepsAll = useMemo(
    () =>
      (data?.steps ?? [])
        .filter((s) => s.shift === shift)
        .sort((a, b) => a.stepOrder - b.stepOrder),
    [data?.steps, shift]
  );

  const pendingForms = useMemo(() => {
    if (!profile) return [];
    return computePendingForms(
      profile,
      data?.assessments ?? [],
      data?.logicalToday ?? '2027-01-01'
    );
  }, [profile, data?.assessments, data?.logicalToday]);

  const labNotifications = useMemo(() => {
    if (!profile) {
      return { allNotices: [], unreadNotices: [], unreadCount: 0 };
    }
    return buildLabNotifications(
      profile,
      products,
      pendingForms,
      data?.activeSosCrisis ?? null,
      data?.logicalToday ?? '2027-01-01'
    );
  }, [profile, products, pendingForms, data?.activeSosCrisis, data?.logicalToday]);

  async function handleMarkReadNotification(noticeId: string) {
    try {
      await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markReadNotificationId: noticeId }),
      });
      await loadData();
    } catch {
      // silent
    }
  }

  async function handleMarkAllNotificationsRead() {
    if (!profile) return;
    const merged = Array.from(
      new Set([
        ...(profile.readNotificationIds ?? []),
        ...labNotifications.allNotices.map((n) => n.id),
      ])
    );
    try {
      await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ readNotificationIds: merged }),
      });
      await loadData();
    } catch {
      show('Erro ao marcar avisos como lidos.', 'alert');
    }
  }

  return (
    <ModuleGuard moduleId="avenca">
      <PageHeader
        title="Avenca"
        subtitle={`${persona.name} · ${persona.focus}`}
        backHref="/"
        right={
          <div className={styles.rowGap2}>
            <button
              type="button"
              className={styles.bellBtn}
              aria-label="Avisos do Laboratório"
              onClick={() => setNotifOpen(true)}
            >
              <Bell size={16} strokeWidth={1.9} aria-hidden="true" />
              {labNotifications.unreadCount > 0 ? (
                <span className={styles.bellBadge}>{labNotifications.unreadCount}</span>
              ) : null}
            </button>
            <Link href="/ajustes/regras?tab=avenca">
              <Button size="sm" variant="ghost">
                Regras
              </Button>
            </Link>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setPlayerOpen(true)}
            >
              <Play size={14} strokeWidth={2} aria-hidden="true" />
              <span>Lavabo</span>
            </Button>
          </div>
        }
      />

      <div className={styles.page}>
        {feedback ? (
          <p
            className={`${styles.feedback} ${
              feedbackTone === 'alert' ? styles.toneAlert : styles.toneOk
            }`}
          >
            {feedback}
          </p>
        ) : null}

        {/* Sub-navegação portátil da Avenca */}
        <nav className={styles.subNavWrap} aria-label="Navegação do módulo Avenca">
          {AVENCA_NAV_ITEMS.map((item) => {
            const isCurrent =
              activeSubview === item.key ||
              (activeSubview === 'rotina' && item.key === 'hoje');
            return (
              <Link
                key={item.key}
                href={avencaHref(basePath, item.key)}
                className={`${styles.subNavItem} ${isCurrent ? styles.subNavActive : ''}`}
                aria-current={isCurrent ? 'page' : undefined}
              >
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {loading && !data ? (
          <p className={styles.statusNote}>Carregando Avenca...</p>
        ) : activeSubview === 'sos' && profile ? (
          <AvencaSosPanel
            profile={profile}
            activeSosCrisis={data?.activeSosCrisis ?? null}
            logicalToday={data?.logicalToday ?? '2027-01-01'}
            onRefresh={loadData}
            onNotify={show}
          />
        ) : activeSubview === 'perfil' && profile ? (
          <ProfilePanel
            profile={profile}
            medications={data?.medications ?? []}
            contextEntries={data?.contextEntries ?? []}
            assessments={data?.assessments ?? []}
            logicalToday={data?.logicalToday ?? '2027-01-01'}
            onRefresh={loadData}
            onNotify={show}
          />
        ) : activeSubview === 'estatisticas' && profile ? (
          <AvencaStatsPanel onNotify={show} />
        ) : activeSubview === 'amigos' && profile ? (
          <AvencaFriendsPanel
            allProducts={products}
            onRefresh={loadData}
            onNotify={show}
          />
        ) : activeSubview === 'bancada' && profile ? (
          <AvencaBancadaPanel
            profile={profile}
            products={products}
            medications={data?.medications ?? []}
            logicalToday={data?.logicalToday ?? '2027-01-01'}
            onRefresh={loadData}
            onNotify={show}
            onInspectActive={(id) => {
              setActiveInfoId(id);
              setActiveInfoOpen(true);
            }}
            onOpenCompendium={() => {
              setActiveInfoId(null);
              setActiveInfoOpen(true);
            }}
          />
        ) : activeSubview === 'playlists' && profile ? (
          <AvencaPlaylistsPanel
            profile={profile}
            products={products}
            playlists={playlists}
            onRefresh={loadData}
            onNotify={show}
            onActivateAndOpenPlayer={async (playlistId) => {
              await handleSelectPlaylist(playlistId);
              setPlayerOpen(true);
            }}
          />
        ) : profile && routineSession ? (
          <div className={styles.layoutGrid}>
            <div className={styles.stack}>
              {/* Hero Vivo com Planta 5 Estágios + Guardiã */}
              <section className={styles.heroCard} aria-label="Estado da Avenca">
                <div className={styles.heroTop}>
                  <button
                    type="button"
                    className={styles.plantTrigger}
                    onClick={() => setPlantSheetOpen(true)}
                    aria-label="Ver estágios e vitalidade da planta"
                  >
                    <PlantStage stage={plantStageKey} watering={watering} size={82} />
                    <span className={styles.plantCaption}>
                      {PLANT_STAGE_META[plantStageKey].label}
                    </span>
                  </button>

                  <div className={styles.heroCopy}>
                    <span
                      className={`${styles.personaBadge} ${
                        persona.id === 'jaci' ? styles.personaBadgeNight : ''
                      }`}
                    >
                      {persona.id === 'araci' ? <Sun size={12} /> : <Moon size={12} />}
                      <span>{persona.title}</span>
                    </span>
                    <h2 className={styles.heroTitle}>{persona.greeting}</h2>
                    <div className={styles.vitalityMetrics}>
                      <span className={styles.metricPill}>
                        {profile.plantPoints} pts vitalidade
                      </span>
                      <span className={styles.metricPill}>
                        {profile.plantGrowthDays}d crescimento
                      </span>
                      <span className={styles.metricPill}>
                        {profile.plantStreakDays}d ritmo
                      </span>
                    </div>
                  </div>
                </div>

                {routineSession.guard.active && routineSession.guard.reason ? (
                  <div
                    className={`${styles.guardBanner} ${
                      routineSession.guard.mode === 'sos' ? styles.guardBannerAlert : ''
                    }`}
                  >
                    <ShieldAlert size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>{routineSession.guard.reason}</span>
                  </div>
                ) : null}

                <Button variant="primary" fullWidth onClick={() => setPlayerOpen(true)}>
                  <Play size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Iniciar Rotina Guiada ({routineSession.items.length} passos)</span>
                </Button>
              </section>

              {pendingForms.length > 0 ? (
                <div className={styles.guardBanner}>
                  <CalendarClock size={16} strokeWidth={1.75} aria-hidden="true" />
                  <div className={styles.rowBetween} style={{ flex: 1 }}>
                    <span>
                      <strong>{pendingForms[0].title}</strong> pendente ({pendingForms.length} no
                      total)
                    </span>
                    <Link
                      href={avencaHref(basePath, 'perfil', {
                        openForm: pendingForms[0].kind,
                      })}
                    >
                      <Button size="sm" variant="secondary">
                        Responder
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : null}

              {/* Check-in 1 toque + Reforço FPS + Pulso Rápido */}
              <div className={styles.quickActionsGrid}>
                <button
                  type="button"
                  className={`${styles.quickTile} ${
                    data?.todayLogs.manha ? styles.quickTileDone : ''
                  }`}
                  disabled={Boolean(data?.todayLogs.manha) || busyAction}
                  onClick={() => void handleUnassistedCheckin('manha')}
                >
                  <span className={styles.quickTileTitle}>
                    {data?.todayLogs.manha ? '✓ Manhã concluída' : 'Check-in Manhã (1 toque)'}
                  </span>
                  <span className={styles.quickTileMeta}>
                    {data?.todayLogs.manha
                      ? 'Presença registrada hoje'
                      : 'Desassistido · +12 pts vitalidade'}
                  </span>
                </button>

                <button
                  type="button"
                  className={`${styles.quickTile} ${
                    data?.todayLogs.noite ? styles.quickTileDone : ''
                  }`}
                  disabled={Boolean(data?.todayLogs.noite) || busyAction}
                  onClick={() => void handleUnassistedCheckin('noite')}
                >
                  <span className={styles.quickTileTitle}>
                    {data?.todayLogs.noite ? '✓ Noite concluída' : 'Check-in Noite (1 toque)'}
                  </span>
                  <span className={styles.quickTileMeta}>
                    {data?.todayLogs.noite
                      ? 'Presença registrada hoje'
                      : 'Desassistido · +12 pts vitalidade'}
                  </span>
                </button>

                <button
                  type="button"
                  className={`${styles.quickTile} ${
                    profile.spfCountToday >= SPF_MAX_DAILY ? styles.quickTileDone : ''
                  }`}
                  disabled={busyAction}
                  onClick={() => void handleSpfBoost()}
                >
                  <span className={styles.quickTileTitle}>
                    Reforço FPS ({profile.spfCountToday}/{SPF_MAX_DAILY})
                  </span>
                  <span className={styles.quickTileMeta}>
                    {profile.spfCountToday >= SPF_MAX_DAILY
                      ? 'Escudo solar completo hoje'
                      : '+15 pts vitalidade por reaplicação'}
                  </span>
                </button>

                <button
                  type="button"
                  className={`${styles.quickTile} ${
                    profile.lastQuickCheckin?.loggedDate === data?.logicalToday
                      ? styles.quickTileDone
                      : ''
                  }`}
                  onClick={() => setPulseSheetOpen(true)}
                >
                  <span className={styles.quickTileTitle}>
                    <Activity size={13} style={{ display: 'inline', marginRight: 4 }} />
                    Pulso Rápido do Dia
                  </span>
                  <span className={styles.quickTileMeta}>
                    {profile.lastQuickCheckin?.loggedDate === data?.logicalToday
                      ? `Hoje: ${profile.lastQuickCheckin.sensoryState}`
                      : 'Estado sensorial + gatilhos 24h'}
                  </span>
                </button>
              </div>

              {/* Rotina do Turno */}
              <Card compact>
                <div className={styles.stack}>
                  <div className={styles.rowBetween}>
                    <div>
                      <strong className={styles.stepTitle}>Rotina do Turno</strong>
                      <p className={styles.stepMeta}>
                        Fonte: {routineSession.sourceLabel} · Ordem fisiológica automática
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setTurnsSheetOpen(true)}
                    >
                      <Settings2 size={14} aria-hidden="true" />
                      <span>Gerenciar Turnos</span>
                    </Button>
                  </div>

                  <div className={styles.segmented} role="tablist" aria-label="Turno">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={shift === 'manha'}
                      className={`${styles.segBtn} ${shift === 'manha' ? styles.segActive : ''}`}
                      onClick={() => setShift('manha')}
                    >
                      Manhã · Araci {data?.todayLogs.manha ? '✓' : ''}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={shift === 'noite'}
                      className={`${styles.segBtn} ${shift === 'noite' ? styles.segActive : ''}`}
                      onClick={() => setShift('noite')}
                    >
                      Noite · Jaci {data?.todayLogs.noite ? '✓' : ''}
                    </button>
                  </div>

                  <div className={styles.rowBetween}>
                    <div style={{ flex: 1, minWidth: 180 }}>
                      <Select
                        id="active-playlist-select"
                        label="Playlist ativa no lavabo"
                        value={profile.activePlaylistId ?? ''}
                        onChange={(e) =>
                          void handleSelectPlaylist(e.target.value ? e.target.value : null)
                        }
                      >
                        <option value="">Automático (Fila + Hoje / Turnos / Bancada)</option>
                        {playlists.map((pl) => (
                          <option key={pl.id} value={pl.id}>
                            {pl.name} ({pl.productIds.length} itens)
                          </option>
                        ))}
                      </Select>
                    </div>

                    <button
                      type="button"
                      className={`${styles.chip} ${
                        routineSession.postShaveLockActive ? styles.chipActive : ''
                      }`}
                      style={{ marginTop: 18 }}
                      onClick={() => void handleToggleShavedToday()}
                    >
                      <Scissors size={13} aria-hidden="true" />
                      <span>
                        {routineSession.postShaveLockActive
                          ? 'Lâmina 24h ativa'
                          : 'Passei lâmina hoje'}
                      </span>
                    </button>
                  </div>

                  {routineSession.items.length === 0 ? (
                    <EmptyState
                      title="Nenhum passo montado para este turno"
                      description="Cadastre produtos na Bancada, marque na fila + Hoje ou crie uma Playlist."
                      action={
                        <Link href={avencaHref(basePath, 'bancada')}>
                          <Button variant="primary">Ir para Bancada</Button>
                        </Link>
                      }
                    />
                  ) : (
                    <div className={styles.stepList}>
                      {routineSession.items.map((item, idx) => {
                        const resolvedActives = new Map<string, string>();
                        for (const k of item.product.keyActives) {
                          const found = findActiveIngredient(k);
                          if (found) resolvedActives.set(found.id, found.name);
                        }
                        if (resolvedActives.size === 0 && item.product.activeIngredient) {
                          for (const found of extractCanonicalActivesFromText(
                            item.product.activeIngredient
                          )) {
                            resolvedActives.set(found.id, found.name);
                          }
                        }

                        return (
                          <div key={item.product.id} className={styles.stepRow}>
                            <span className={styles.bottleWrap}>
                              <ProductBottle
                                style={item.product.bottleStyle}
                                tone={item.product.bottleTone}
                                accentColor={item.product.accentColor}
                                volume={item.product.volume}
                                usageCount={item.product.usageCount}
                                scale="sm"
                                label={item.product.name}
                              />
                            </span>
                            <div className={styles.stepCopy}>
                              <span className={styles.stepTitle}>
                                {idx + 1}. {item.product.name}
                              </span>
                              <span className={styles.stepMeta}>
                                {getAvencaCategoryLabel(item.product.category)}
                                {item.waitTimeSeconds > 0
                                  ? ` · pausa ${item.waitTimeSeconds}s`
                                  : item.isCleanser
                                  ? ' · limpeza 60s'
                                  : ''}
                              </span>
                              {item.zonalLockWarning ? (
                                <span className={styles.badgeAlert}>
                                  Zonal Lock: {item.zonalLockWarning}
                                </span>
                              ) : null}
                              {item.isInjectedBackup ? (
                                <span className={styles.badgeOk}>
                                  Backup de barreira injetado
                                </span>
                              ) : null}
                              {resolvedActives.size > 0 ? (
                                <div className={styles.chipStrip} style={{ marginTop: 2 }}>
                                  {Array.from(resolvedActives.entries()).map(([id, name]) => (
                                    <button
                                      key={id}
                                      type="button"
                                      className={styles.activeBadgeBtn}
                                      onClick={() => {
                                        setActiveInfoId(id);
                                        setActiveInfoOpen(true);
                                      }}
                                    >
                                      <Sparkles size={10} />
                                      <span>{name}</span>
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {data?.todayLogs[shift] ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleUndoShiftLog(data.todayLogs[shift]!.id)}
                    >
                      <Undo2 size={14} aria-hidden="true" />
                      <span>Desfazer conclusão de {shift === 'manha' ? 'Manhã' : 'Noite'}</span>
                    </Button>
                  ) : null}
                </div>
              </Card>
            </div>

            <aside className={styles.stack}>
              <Card compact>
                <div className={styles.stack}>
                  <strong className={styles.stepTitle}>Atalhos do Lavabo</strong>
                  <Link href={avencaHref(basePath, 'bancada')}>
                    <Button variant="secondary" fullWidth>
                      Abrir Bancada ({eligibleBenchProducts.length} frascos)
                    </Button>
                  </Link>
                  <Link href={avencaHref(basePath, 'playlists')}>
                    <Button variant="secondary" fullWidth>
                      Playlists ({playlists.length})
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    fullWidth
                    onClick={() => {
                      setActiveInfoId(null);
                      setActiveInfoOpen(true);
                    }}
                  >
                    Compêndio 16 Ativos &amp; Matriz
                  </Button>
                </div>
              </Card>

              <Card compact>
                <div className={styles.stack}>
                  <div className={styles.rowBetween}>
                    <strong className={styles.stepTitle}>Missões Diárias</strong>
                    <span className={styles.kpiLabel}>
                      {(data?.dailyMissions ?? []).filter((m) => m.completed).length}/
                      {(data?.dailyMissions ?? []).length}
                    </span>
                  </div>
                  {(data?.dailyMissions ?? []).length === 0 ? (
                    <p className={styles.stepMeta}>
                      Rotina, FPS, sono &ge; 7h e água &ge; 2L somam pontos extras na planta.
                    </p>
                  ) : (
                    <div className={styles.stack}>
                      {(data?.dailyMissions ?? []).map((m) => (
                        <div
                          key={m.id}
                          className={`${styles.missionRow} ${
                            m.completed ? styles.missionRowDone : ''
                          }`}
                        >
                          <div className={styles.rowGap2}>
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span className={styles.stepMeta}>{m.title}</span>
                          </div>
                          <span className={m.completed ? styles.badgeOk : styles.badgeNeutral}>
                            {m.completed ? 'Feito' : `+${m.points}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            </aside>
          </div>
        ) : null}
      </div>

      {/* Player Imersivo de Lavabo Overlay (zero conhecimento no AppShell) */}
      {routineSession ? (
        <AvencaRoutinePlayer
          open={playerOpen}
          session={routineSession}
          logicalToday={data?.logicalToday ?? '2027-01-01'}
          initialPlayerState={profile?.activePlayerStep}
          onClose={(didComplete) => {
            setPlayerOpen(false);
            if (activeSubview === 'rotina') {
              router.push(avencaHref(basePath, 'hoje'));
            }
            if (didComplete) {
              triggerWateringAnimation();
            }
          }}
          onInspectActive={(id) => {
            setActiveInfoId(id);
            setActiveInfoOpen(true);
          }}
          onCompleted={async (res) => {
            if (res.clientEventId) {
              showUndoToast({
                clientEventId: res.clientEventId,
                label: res.label,
                moduleId: 'avenca',
                queued: false,
              });
            }
            notifyDataChanged();
            void refreshProgress();
            await loadData();
          }}
        />
      ) : null}

      {/* Compêndio & Simulador de Interações */}
      <ActiveInfoSheet
        open={activeInfoOpen}
        onClose={() => setActiveInfoOpen(false)}
        initialActiveId={activeInfoId}
        profileContext={
          profile
            ? {
                skinType: profile.skinType,
                suspectedConditions: profile.suspectedConditions,
                medications: data?.medications ?? [],
                hotShowerSensitivity: profile.hotShowerSensitivity,
                chinSensitized: routineSession?.postShaveLockActive,
                sosActive: Boolean(data?.activeSosCrisis?.isActive),
              }
            : undefined
        }
      />

      {/* Sheet da Planta & Histórico de Vitalidade */}
      <Sheet
        open={plantSheetOpen}
        onClose={() => setPlantSheetOpen(false)}
        title="Vitalidade da Avenca"
      >
        <div className={styles.stack}>
          <div className={styles.previewBanner}>
            <PlantStage stage={plantStageKey} size={76} />
            <div className={styles.stepCopy}>
              <strong className={styles.stepTitle}>
                {PLANT_STAGE_META[plantStageKey].label}
              </strong>
              <span className={styles.stepMeta}>
                {profile?.plantPoints ?? 0} pts · {profile?.plantGrowthDays ?? 0} dias de crescimento · {profile?.plantStreakDays ?? 0}d de ritmo
              </span>
              <p className={styles.statusNote}>
                {PLANT_STAGE_META[plantStageKey].description}
              </p>
            </div>
          </div>

          <strong className={styles.stepTitle}>Os 5 Estágios Botânicos</strong>
          <div className={styles.stepList}>
            {(['seed', 'sprout', 'growing', 'radiant', 'thirsty'] as PlantStageKey[]).map(
              (st) => (
                <div key={st} className={styles.turnoRow}>
                  <div className={styles.stepCopy}>
                    <span className={styles.stepTitle}>
                      {PLANT_STAGE_META[st].label}{' '}
                      {plantStageKey === st ? '· Atual' : ''}
                    </span>
                    <span className={styles.stepMeta}>{PLANT_STAGE_META[st].rangeLabel}</span>
                    <span className={styles.stepNote}>{PLANT_STAGE_META[st].description}</span>
                  </div>
                </div>
              )
            )}
          </div>

          <strong className={styles.stepTitle}>Histórico Recente de Vitalidade</strong>
          {(data?.vitalityLogs ?? []).length === 0 ? (
            <p className={styles.statusNote}>
              Conclua sua primeira rotina guiada, check-in ou Reforço FPS para registrar vitalidade.
            </p>
          ) : (
            <div className={styles.stepList}>
              {(data?.vitalityLogs ?? []).slice(0, 12).map((log) => (
                <div key={log.id} className={styles.turnoRow}>
                  <span className={styles.stepMeta}>
                    {log.loggedDate} · {log.actionType.replace(/_/g, ' ')}
                  </span>
                  <span className={styles.badgeOk}>+{log.points} pts</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Sheet>

      {/* Sheet Pulso Rápido do Dia */}
      <Sheet
        open={pulseSheetOpen}
        onClose={() => setPulseSheetOpen(false)}
        title="Pulso Rápido do Dia"
      >
        <form onSubmit={(e) => void handleSubmitPulse(e)} className={styles.stack}>
          <div>
            <span className={styles.fieldLabel}>Q1. Como sua pele amanheceu / está agora?</span>
            <div className={styles.chipStrip}>
              {(
                [
                  ['equilibrada', 'Equilibrada'],
                  ['sede_extrema', 'Sede extrema / repuxando'],
                  ['pico_oleo', 'Pico de óleo na Zona T'],
                  ['sos', 'Ardor / Vermelhidão (SOS)'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`${styles.chip} ${pulseSensory === key ? styles.chipActive : ''}`}
                  onClick={() => setPulseSensory(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className={styles.fieldLabel}>Q2. Gatilhos nas últimas 24h</span>
            <div className={styles.chipStrip}>
              {PULSE_TRIGGERS.map((trg) => {
                const selected = pulseTriggers.includes(trg);
                return (
                  <button
                    key={trg}
                    type="button"
                    className={`${styles.chip} ${selected ? styles.chipActive : ''}`}
                    onClick={() =>
                      setPulseTriggers((prev) =>
                        prev.includes(trg) ? prev.filter((x) => x !== trg) : [...prev, trg]
                      )
                    }
                  >
                    {trg}
                  </button>
                );
              })}
            </div>
          </div>

          <Textarea
            id="pulse-note"
            label="Nota breve (opc.)"
            placeholder="Ex.: Senti leve pinicação perto do nariz..."
            value={pulseNote}
            onChange={(e) => setPulseNote(e.target.value)}
          />

          <Button type="submit" variant="primary" fullWidth disabled={pulseBusy}>
            <Droplets size={15} />
            <span>{pulseBusy ? 'Salvando...' : 'Registrar Pulso (+10 pts)'}</span>
          </Button>
        </form>
      </Sheet>

      {/* Drawer Rápido Gerenciar Turnos (compatível com avenca_routine_steps) */}
      <Sheet
        open={turnsSheetOpen}
        onClose={() => setTurnsSheetOpen(false)}
        title={`Gerenciar Turnos · ${shift === 'manha' ? 'Manhã' : 'Noite'}`}
      >
        <div className={styles.stack}>
          <form onSubmit={(e) => void handleAddRoutineStep(e)} className={styles.stack}>
            <Select
              id="step-prod"
              label="Produto da Bancada"
              value={stepProductId}
              onChange={(e) => setStepProductId(e.target.value)}
            >
              {eligibleBenchProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>

            <div>
              <span className={styles.fieldLabel}>Dias da semana</span>
              <div className={styles.chipStrip}>
                {AVENCA_WEEKDAYS.map((d) => {
                  const active = stepDays.includes(d.index);
                  return (
                    <button
                      key={d.index}
                      type="button"
                      className={`${styles.dayChip} ${active ? styles.dayChipActive : ''}`}
                      onClick={() =>
                        setStepDays((prev) =>
                          prev.includes(d.index)
                            ? prev.length > 1
                              ? prev.filter((x) => x !== d.index)
                              : prev
                            : [...prev, d.index].sort((a, b) => a - b)
                        )
                      }
                    >
                      {d.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.formGrid2}>
              <Input
                id="step-wait"
                type="number"
                min={0}
                max={1800}
                label="Pausa (seg)"
                value={stepWait}
                onChange={(e) => setStepWait(e.target.value)}
              />
              <Input
                id="step-note"
                label="Instrução (opc.)"
                placeholder="Ex.: 3 gotas"
                value={stepInstruction}
                onChange={(e) => setStepInstruction(e.target.value)}
              />
            </div>

            <Button type="submit" variant="primary" fullWidth>
              <Plus size={14} />
              <span>Adicionar etapa em {shift === 'manha' ? 'Manhã' : 'Noite'}</span>
            </Button>
          </form>

          {shiftStepsAll.length === 0 ? (
            <p className={styles.statusNote}>Nenhuma etapa cadastrada para este turno.</p>
          ) : (
            <div className={styles.stepList}>
              {shiftStepsAll.map((st, idx) => (
                <div key={st.id} className={styles.turnoRow}>
                  <div className={styles.stepCopy}>
                    <span className={styles.stepTitle}>{st.productName}</span>
                    <span className={styles.stepMeta}>
                      {formatDaysOfWeekShort(st.daysOfWeek)}
                      {st.waitSeconds > 0 ? ` · ${st.waitSeconds}s` : ''}
                    </span>
                  </div>
                  <div className={styles.rowGap2}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      disabled={idx === 0}
                      onClick={() => void handleReorderStep(st.id, 'up')}
                      aria-label="Subir etapa"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      disabled={idx === shiftStepsAll.length - 1}
                      onClick={() => void handleReorderStep(st.id, 'down')}
                      aria-label="Descer etapa"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => void handleDeleteStep(st.id)}
                      aria-label="Remover etapa"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Sheet>

      {/* Gaveta de Avisos do Laboratório */}
      <Sheet
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Avisos do Laboratório"
      >
        <div className={styles.sheetStack}>
          {labNotifications.allNotices.length === 0 ? (
            <EmptyState
              title="Tudo tranquilo no lavabo"
              description="Araci & Jaci avisarão aqui sobre PAO próximo do vencimento, formulários ou alertas clínicos."
            />
          ) : (
            <>
              <div className={styles.rowBetween}>
                <span className={styles.kpiLabel}>
                  {labNotifications.unreadCount} não lido(s)
                </span>
                {labNotifications.unreadCount > 0 ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleMarkAllNotificationsRead()}
                  >
                    Marcar tudo como lido
                  </Button>
                ) : null}
              </div>

              <div className={styles.stack}>
                {labNotifications.allNotices.map((notice) => (
                  <div
                    key={notice.id}
                    className={`${styles.guardBanner} ${
                      notice.severity === 'alert'
                        ? styles.guardBannerAlert
                        : notice.read
                          ? styles.guardBannerOk
                          : ''
                    }`}
                  >
                    <div className={styles.stack} style={{ width: '100%' }}>
                      <div className={styles.rowBetween}>
                        <strong>
                          {notice.guardian} · {notice.title}
                        </strong>
                        {!notice.read ? (
                          <span className={styles.badgeAlert}>Novo</span>
                        ) : (
                          <span className={styles.badgeNeutral}>Lido</span>
                        )}
                      </div>
                      <p className={styles.stepMeta}>{notice.message}</p>
                      <div className={styles.rowBetween}>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            if (!notice.read) {
                              void handleMarkReadNotification(notice.id);
                            }
                            setNotifOpen(false);
                            router.push(
                              avencaHref(basePath, notice.targetSubview, notice.targetQuery)
                            );
                          }}
                        >
                          Abrir área
                        </Button>
                        {!notice.read ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleMarkReadNotification(notice.id)}
                          >
                            Marcar lido
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </Sheet>
    </ModuleGuard>
  );
}
