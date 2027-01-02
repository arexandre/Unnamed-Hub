'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Pause,
  Play,
  SkipForward,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { extractCanonicalActivesFromText, findActiveIngredient } from '@/core/avenca/activesCompendium';
import type { BuiltRoutineSession } from '@/core/avenca/clinicalEngine';
import { selectContextualTip } from '@/core/avenca/contextualTips';
import type { ActivePlayerStepState } from '@/core/avenca/types';
import { getAvencaCategoryLabel } from '@/core/sprint4/avenca';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ProductBottle } from './ProductBottle';
import styles from './Avenca.module.scss';

export interface AvencaRoutinePlayerProps {
  open: boolean;
  session: BuiltRoutineSession;
  logicalToday: string;
  initialPlayerState?: ActivePlayerStepState | null;
  onClose: (didComplete: boolean) => void;
  onInspectActive: (activeId: string) => void;
  onCompleted: (result: {
    vitalityAwarded: number;
    growthAdvanced: boolean;
    clientEventId?: string | null;
    label: string;
  }) => Promise<void> | void;
}

function playZenChord528() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const freqs = [528, 660];
    freqs.forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.3);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => null);
    }, 1500);
  } catch {
    // Web Audio unavailable in headless environments
  }
}

export function AvencaRoutinePlayer({
  open,
  session,
  logicalToday,
  initialPlayerState,
  onClose,
  onInspectActive,
  onCompleted,
}: AvencaRoutinePlayerProps) {
  const items = session.items;
  const [stepIdx, setStepIdx] = useState(0);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerFinished, setTimerFinished] = useState(false);
  const [seenTipIds, setSeenTipIds] = useState<string[]>([]);
  const [tipSeed, setTipSeed] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [completionInfo, setCompletionInfo] = useState<{
    vitalityAwarded: number;
    growthAdvanced: boolean;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const initializedRef = useRef(false);

  // Lock body scroll cleanly without touching AppShell
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Restore saved activePlayerStep on open
  useEffect(() => {
    if (!open) {
      initializedRef.current = false;
      return;
    }
    if (initializedRef.current) return;
    initializedRef.current = true;
    setCompletionInfo(null);
    setErrorMsg('');
    setCompletedIds([]);

    let startIdx = 0;
    if (
      initialPlayerState &&
      initialPlayerState.businessDate === logicalToday &&
      initialPlayerState.shift === session.shift &&
      typeof initialPlayerState.stepIndex === 'number' &&
      initialPlayerState.stepIndex >= 0 &&
      initialPlayerState.stepIndex < items.length
    ) {
      startIdx = initialPlayerState.stepIndex;
    }
    setStepIdx(startIdx);
    const first = items[startIdx];
    const defaultTimer = first ? (first.isCleanser ? 60 : first.waitTimeSeconds) : 0;
    setTimerSeconds(defaultTimer);
    setTimerRunning(false);
    setTimerFinished(false);
  }, [open, initialPlayerState, logicalToday, session.shift, items]);

  const currentItem = items[stepIdx] ?? null;

  // Persist activePlayerStep in D1
  const persistStep = useCallback(
    (nextIdx: number, productId?: string) => {
      void fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activePlayerStep: {
            shift: session.shift,
            stepIndex: nextIdx,
            productId: productId ?? '',
            businessDate: logicalToday,
            updatedAt: new Date().toISOString(),
          },
        }),
      }).catch(() => null);
    },
    [session.shift, logicalToday]
  );

  // Timer tick + 528Hz/660Hz + vibration on zero
  useEffect(() => {
    if (!open || !timerRunning) return;
    if (timerSeconds <= 0) {
      setTimerRunning(false);
      return;
    }
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setTimerFinished(true);
          playZenChord528();
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([80, 40, 80]);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, timerRunning, timerSeconds]);

  const goToStep = useCallback(
    (nextIdx: number) => {
      if (nextIdx < 0 || nextIdx >= items.length) return;
      const item = items[nextIdx];
      setStepIdx(nextIdx);
      setTimerSeconds(item.isCleanser ? 60 : item.waitTimeSeconds);
      setTimerRunning(false);
      setTimerFinished(false);
      setTipSeed((s) => s + 1);
      persistStep(nextIdx, item.product.id);
    },
    [items, persistStep]
  );

  const currentTip = useMemo(() => {
    return selectContextualTip({
      excludeIds: seenTipIds,
      seedIndex: tipSeed + stepIdx,
    });
  }, [seenTipIds, tipSeed, stepIdx]);

  const currentActives = useMemo(() => {
    if (!currentItem) return [];
    const seen = new Map<string, string>();
    for (const key of currentItem.product.keyActives) {
      const found = findActiveIngredient(key);
      if (found) seen.set(found.id, found.name);
    }
    if (seen.size === 0 && currentItem.product.activeIngredient) {
      for (const found of extractCanonicalActivesFromText(currentItem.product.activeIngredient)) {
        seen.set(found.id, found.name);
      }
    }
    return Array.from(seen.entries()).map(([id, name]) => ({ id, name }));
  }, [currentItem]);

  async function handleFinishRoutine(finalCompletedIds: string[]) {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/avenca/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessDate: logicalToday,
          shift: session.shift,
          mode: 'assisted',
          completedStepIds: finalCompletedIds,
          usedProductIds: items.map((it) => it.product.id),
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        vitalityAwarded?: number;
        growthAdvanced?: boolean;
        clientEventId?: string | null;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error ?? 'Erro ao concluir rotina.');
        return;
      }
      const vitalityAwarded = json.vitalityAwarded ?? (session.shift === 'manha' ? 30 : 40);
      const growthAdvanced = Boolean(json.growthAdvanced);
      setCompletionInfo({ vitalityAwarded, growthAdvanced });
      await onCompleted({
        vitalityAwarded,
        growthAdvanced,
        clientEventId: json.clientEventId,
        label: session.shift === 'manha' ? 'Avenca · Manhã Guiada' : 'Avenca · Noite Guiada',
      });
    } catch {
      setErrorMsg('Sem conexão ao registrar conclusão.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleNextOrComplete() {
    if (!currentItem) return;
    const nextCompleted = completedIds.includes(currentItem.product.id)
      ? completedIds
      : [...completedIds, currentItem.product.id];
    setCompletedIds(nextCompleted);

    if (stepIdx < items.length - 1) {
      goToStep(stepIdx + 1);
    } else {
      void handleFinishRoutine(nextCompleted);
    }
  }

  if (!open) return null;

  const timerModeLabel = currentItem?.isCleanser
    ? 'Tempo de Limpeza / Massagem'
    : 'Pausa de Absorção / Secagem';
  const showTimer =
    Boolean(currentItem) &&
    (currentItem!.isCleanser || currentItem!.waitTimeSeconds > 0);

  return (
    <div
      className={styles.playerOverlay}
      role="dialog"
      aria-modal="true"
      aria-label="Player Imersivo de Lavabo Avenca"
    >
      <div className={styles.playerHeader}>
        <button
          type="button"
          className={styles.playerCloseBtn}
          onClick={() => onClose(Boolean(completionInfo))}
          aria-label="Fechar player"
        >
          <X size={20} strokeWidth={1.75} />
        </button>

        <span
          className={`${styles.personaBadge} ${
            session.persona.id === 'jaci' ? styles.personaBadgeNight : ''
          }`}
        >
          {session.persona.name} · {session.shift === 'manha' ? 'Manhã' : 'Noite'}
        </span>

        <span className={styles.metricPill}>
          {completionInfo
            ? `${items.length}/${items.length}`
            : items.length > 0
            ? `${stepIdx + 1} de ${items.length}`
            : '0 de 0'}
        </span>
      </div>

      <div className={styles.playerProgressBar}>
        <ProgressBar
          value={completionInfo ? items.length : stepIdx + 1}
          max={Math.max(1, items.length)}
          thin
          label="Progresso da rotina no lavabo"
        />
      </div>

      {items.length === 0 ? (
        <div className={styles.completionBox}>
          <strong className={styles.playerTitle}>Nenhum frasco na rotina deste turno</strong>
          <p className={styles.statusNote}>
            Adicione produtos na Bancada ou ative uma Playlist para usar o Player Imersivo.
          </p>
          <Button variant="primary" onClick={() => onClose(false)}>
            Voltar ao Painel
          </Button>
        </div>
      ) : completionInfo ? (
        <div className={styles.completionBox}>
          <span className={styles.badgeOk}>
            <Check size={14} strokeWidth={2.5} aria-hidden="true" />
            Rotina Concluída
          </span>
          <h2 className={styles.playerTitle}>
            +{completionInfo.vitalityAwarded} pts de Vitalidade
          </h2>
          <p className={styles.statusNote}>
            {completionInfo.growthAdvanced
              ? 'Sua Avenca ganhou +1 dia de crescimento e recebeu rega completa!'
              : 'Turno registrado na ofensiva do Hub e consumo dos frascos atualizado.'}
          </p>
          <Button
            variant="primary"
            onClick={() => onClose(true)}
          >
            <Droplets size={16} strokeWidth={2} aria-hidden="true" />
            <span>Voltar e regar Avenca</span>
          </Button>
        </div>
      ) : currentItem ? (
        <>
          <div className={styles.playerStage}>
            <div className={styles.playerBottleBox}>
              <ProductBottle
                style={currentItem.product.bottleStyle}
                tone={currentItem.product.bottleTone}
                accentColor={currentItem.product.accentColor}
                volume={currentItem.product.volume}
                usageCount={currentItem.product.usageCount}
                scale="lg"
                label={currentItem.product.name}
              />
              <span className={styles.stepMeta}>
                {currentItem.product.brand ? `${currentItem.product.brand} · ` : ''}
                {getAvencaCategoryLabel(currentItem.product.category)} · {currentItem.product.volume}
              </span>
              <h2 className={styles.playerTitle}>{currentItem.product.name}</h2>
            </div>

            {currentActives.length > 0 ? (
              <div className={styles.chipStrip} style={{ justifyContent: 'center' }}>
                {currentActives.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    className={styles.activeBadgeBtn}
                    onClick={() => onInspectActive(act.id)}
                  >
                    <Sparkles size={12} strokeWidth={1.75} aria-hidden="true" />
                    <span>{act.name}</span>
                  </button>
                ))}
              </div>
            ) : null}

            {currentItem.zonalLockWarning ? (
              <div className={`${styles.guardBanner} ${styles.guardBannerAlert}`} style={{ width: '100%', maxWidth: 420 }}>
                <span>
                  <strong>Zonal Lock Pós-Lâmina:</strong> {currentItem.zonalLockWarning}
                </span>
              </div>
            ) : currentItem.isInjectedBackup ? (
              <div className={`${styles.guardBanner} ${styles.guardBannerOk}`} style={{ width: '100%', maxWidth: 420 }}>
                <span>
                  <strong>Backup de Barreira Injetado:</strong> substituindo ativo suspenso pela Blindagem Clínica.
                </span>
              </div>
            ) : currentItem.instruction ? (
              <p className={styles.statusNote} style={{ maxWidth: 420 }}>
                {currentItem.instruction}
              </p>
            ) : null}

            {showTimer ? (
              <div className={styles.playerTimerCard}>
                <span className={styles.stepMeta}>{timerModeLabel}</span>
                <span className={styles.playerTimerValue}>
                  {String(Math.floor(timerSeconds / 60)).padStart(2, '0')}:
                  {String(timerSeconds % 60).padStart(2, '0')}
                </span>
                <div className={styles.rowGap2}>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={timerSeconds <= 0}
                    onClick={() => setTimerRunning((r) => !r)}
                  >
                    {timerRunning ? <Pause size={14} /> : <Play size={14} />}
                    <span>{timerRunning ? 'Pausar' : 'Iniciar'}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setTimerRunning(false);
                      setTimerSeconds(0);
                      setTimerFinished(true);
                    }}
                  >
                    <SkipForward size={14} />
                    <span>Pular espera</span>
                  </Button>
                  {timerFinished ? (
                    <span className={styles.badgeOk}>
                      <Volume2 size={12} /> Pronto
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}

            <details className={styles.wisdomDetails}>
              <summary>
                Sabedoria do Lavabo · {currentTip.categoryLabel}: {currentTip.title}
              </summary>
              <div className={styles.wisdomBody}>
                <p>{currentTip.body}</p>
                <button
                  type="button"
                  className={styles.miniBtn}
                  style={{ marginTop: 6 }}
                  onClick={() => {
                    setSeenTipIds((prev) => [...prev, currentTip.id]);
                    setTipSeed((s) => s + 1);
                  }}
                >
                  Outra dica
                </button>
              </div>
            </details>

            {errorMsg ? (
              <p className={`${styles.feedback} ${styles.toneAlert}`}>{errorMsg}</p>
            ) : null}
          </div>

          <div className={styles.playerFooter}>
            <Button
              variant="secondary"
              disabled={stepIdx === 0 || submitting}
              onClick={() => goToStep(stepIdx - 1)}
            >
              <ChevronLeft size={16} />
              <span>Anterior</span>
            </Button>
            <Button
              variant="primary"
              disabled={submitting}
              onClick={handleNextOrComplete}
            >
              <span>
                {submitting
                  ? 'Concluindo...'
                  : stepIdx < items.length - 1
                  ? 'Próximo passo'
                  : 'Concluir rotina'}
              </span>
              {stepIdx < items.length - 1 ? <ChevronRight size={16} /> : <Check size={16} />}
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
