'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, RotateCcw, Send } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { MODULE_REGISTRY } from '@/core/moduleRegistry';
import {
  buildDailyTelegramSummary,
  buildWeeklyEmailSummary,
  localNotificationDispatcher,
} from '@/core/notifications';
import { formatShortDate, formatTimePtBr } from '@/core/time';
import type { PublicAiStatus } from '@/core/ai/config';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './SystemView.module.scss';

export function SystemView() {
  const {
    state,
    logicalToday,
    realClock,
    streak,
    lastSimFeedback,
    toggleModuleEnabled,
    updateStreakThresholds,
    closeCurrentDay,
    advanceLogicalDay,
    resetSimulatedDate,
    resetAllSeed,
    dispatchNotification,
    clearNotificationLogs,
  } = useHub();

  const [floorInput, setFloorInput] = useState(String(state.settings.dailyFloor));
  const [fullInput, setFullInput] = useState(String(state.settings.dailyFullGoal));
  const [thresholdMsg, setThresholdMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [notifMsg, setNotifMsg] = useState('');
  const [aiStatus, setAiStatus] = useState<PublicAiStatus | null>(null);
  const [aiStatusError, setAiStatusError] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/system/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('status'))))
      .then((data: PublicAiStatus) => {
        if (active && data?.ok) setAiStatus(data);
      })
      .catch(() => {
        if (active) setAiStatusError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const adapters = useMemo(() => localNotificationDispatcher.listAdapters(), []);
  const telegramText = useMemo(
    () => buildDailyTelegramSummary(state, streak, logicalToday),
    [state, streak, logicalToday]
  );
  const weeklyEmailText = useMemo(
    () => buildWeeklyEmailSummary(state, streak, logicalToday),
    [state, streak, logicalToday]
  );

  function handleSaveThresholds(e: React.FormEvent) {
    e.preventDefault();
    const f = Number(floorInput) || 4;
    const full = Number(fullInput) || 7;
    updateStreakThresholds(f, full);
    setThresholdMsg('Parâmetros do streak atualizados.');
    window.setTimeout(() => setThresholdMsg(''), 2500);
  }

  function handleSendTelegram() {
    dispatchNotification({
      channel: 'telegram',
      subject: 'Resumo diário do Hub',
      body: telegramText,
    });
    setNotifMsg('Simulação de Telegram adicionada ao log local.');
    window.setTimeout(() => setNotifMsg(''), 2500);
  }

  function handleSendEmail() {
    dispatchNotification({
      channel: 'email_apps_script',
      subject: 'Resumo semanal do Hub (Apps Script)',
      body: weeklyEmailText,
    });
    setNotifMsg('Simulação de e-mail semanal adicionada ao log local.');
    window.setTimeout(() => setNotifMsg(''), 2500);
  }

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotifMsg('Texto copiado.');
    } catch {
      setNotifMsg('Cópia automática indisponível neste navegador.');
    }
    window.setTimeout(() => setNotifMsg(''), 2500);
  }

  const simToneClass =
    lastSimFeedback?.tone === 'ok'
      ? styles.toneOk
      : lastSimFeedback?.tone === 'shield'
      ? styles.toneShield
      : lastSimFeedback?.tone === 'alert'
      ? styles.toneAlert
      : '';

  return (
    <>
      <PageHeader
        title="Sistema"
        subtitle="Admin local, simulador e notificações"
      />

      <div className={styles.page}>
        <SectionHeader title="Módulos ativos (Feature flags)" />
        <Card compact>
          <div className={styles.toggleList}>
            {MODULE_REGISTRY.map((mod) => (
              <div key={mod.id} className={styles.toggleRowWrap}>
                <Toggle
                  checked={state.settings.enabledModules[mod.id] !== false}
                  onChange={() => toggleModuleEnabled(mod.id)}
                  label={mod.name}
                  description={`${mod.description} Ocultar não apaga os dados.`}
                />
              </div>
            ))}
          </div>
        </Card>

        <SectionHeader title="Simulador de data lógica" />
        <Card>
          <div className={styles.sectionCard}>
            <div className={styles.kvGrid}>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Relógio SP real</span>
                <span className={styles.kvValue}>
                  {realClock.dateLabel.slice(0, 5)} · {realClock.timeLabel}
                </span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Dia lógico ativo</span>
                <span className={styles.kvValue}>
                  {formatShortDate(logicalToday)}{' '}
                  {state.settings.simulatedDayOffset !== 0
                    ? `(+${state.settings.simulatedDayOffset}d)`
                    : '(real)'}
                </span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Streak / Escudos</span>
                <span className={styles.kvValue}>
                  {streak.currentStreak}d · {streak.shields}/{streak.maxShields}
                </span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Pontos hoje</span>
                <span className={styles.kvValue}>
                  {streak.todayPoints}/{streak.dailyFloor} (piso)
                </span>
              </div>
            </div>

            {lastSimFeedback ? (
              <p className={`${styles.feedback} ${simToneClass}`}>{lastSimFeedback.message}</p>
            ) : null}

            <div className={styles.btnGrid}>
              <Button variant="primary" size="sm" onClick={closeCurrentDay}>
                Fechar dia
              </Button>
              <Button variant="secondary" size="sm" onClick={() => advanceLogicalDay(1)}>
                Avançar +1 dia
              </Button>
            </div>

            {state.settings.simulatedDayOffset !== 0 ? (
              <Button variant="ghost" size="sm" fullWidth onClick={resetSimulatedDate}>
                Voltar para hoje real
              </Button>
            ) : null}

            {!confirmReset ? (
              <Button
                variant="danger"
                size="sm"
                fullWidth
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Resetar seed inicial</span>
              </Button>
            ) : (
              <div className={styles.confirmBox}>
                <p className={styles.confirmText}>
                  Isso restaura streak 5, 1 escudo e hoje com 1/4 pts, descartando alterações
                  locais. Confirmar?
                </p>
                <div className={styles.btnGrid}>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      resetAllSeed();
                      setFloorInput('4');
                      setFullInput('7');
                      setConfirmReset(false);
                    }}
                  >
                    Confirmar reset
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setConfirmReset(false)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>

        <SectionHeader title="Parâmetros do Streak Consciente" />
        <Card compact>
          <form onSubmit={handleSaveThresholds} className={styles.sectionCard}>
            <div className={styles.kvGrid}>
              <Input
                id="sys-floor"
                type="number"
                min={1}
                max={12}
                label="Piso diário (pts)"
                value={floorInput}
                onChange={(e) => setFloorInput(e.target.value)}
              />
              <Input
                id="sys-full"
                type="number"
                min={1}
                max={15}
                label="Dia completo (pts)"
                value={fullInput}
                onChange={(e) => setFullInput(e.target.value)}
              />
            </div>
            {thresholdMsg ? (
              <p className={`${styles.feedback} ${styles.toneOk}`}>{thresholdMsg}</p>
            ) : null}
            <Button type="submit" variant="secondary" size="sm" fullWidth>
              Salvar parâmetros
            </Button>
          </form>
        </Card>

        <SectionHeader
          title="Central de notificações (simulada)"
          action={
            <Link href="/inara/morador" className={styles.inlineLink}>
              Testar Morador
            </Link>
          }
        />

        {notifMsg ? <p className={`${styles.feedback} ${styles.toneOk}`}>{notifMsg}</p> : null}

        <Card>
          <div className={styles.sectionCard}>
            <div className={styles.channelHeader}>
              <span className={styles.channelTitle}>Telegram (principal)</span>
              <span className={styles.channelStatus}>Simulado</span>
            </div>
            <p className={styles.channelDesc}>{adapters[0].description}</p>
            <pre className={styles.previewBox}>{telegramText}</pre>
            <div className={styles.btnGrid}>
              <Button variant="primary" size="sm" onClick={handleSendTelegram}>
                <Send size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Simular envio</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={() => handleCopy(telegramText)}>
                <Copy size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Copiar</span>
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <div className={styles.sectionCard}>
            <div className={styles.channelHeader}>
              <span className={styles.channelTitle}>E-mail (Google Apps Script)</span>
              <span className={styles.channelStatus}>Simulado</span>
            </div>
            <p className={styles.channelDesc}>{adapters[1].description}</p>
            <pre className={styles.previewBox}>{weeklyEmailText}</pre>
            <div className={styles.btnGrid}>
              <Button variant="primary" size="sm" onClick={handleSendEmail}>
                <Send size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Simular envio</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={() => handleCopy(weeklyEmailText)}>
                <Copy size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Copiar</span>
              </Button>
            </div>
          </div>
        </Card>

        <Card subtle>
          <div className={styles.sectionCard}>
            <div className={styles.channelHeader}>
              <span className={styles.channelTitle}>WhatsApp (via Muse)</span>
              <span className={styles.channelStatus}>Stub desativado</span>
            </div>
            <p className={styles.channelDesc}>{adapters[2].description}</p>
            <Button variant="secondary" size="sm" fullWidth disabled>
              Adaptador indisponível neste protótipo
            </Button>
          </div>
        </Card>

        <SectionHeader
          title="Log local de envios"
          action={
            state.notificationLogs.length > 0 ? (
              <button
                type="button"
                className={styles.inlineLink}
                onClick={clearNotificationLogs}
              >
                Limpar log
              </button>
            ) : undefined
          }
        />

        {state.notificationLogs.length === 0 ? (
          <EmptyState
            title="Nenhum envio simulado"
            description="Use os botões acima ou em /inara para gerar prévias registradas localmente."
          />
        ) : (
          <div className={styles.logList}>
            {state.notificationLogs.map((entry) => (
              <div key={entry.id} className={styles.logRow}>
                <span className={styles.logTitle}>{entry.subject}</span>
                <span className={styles.logMeta}>
                  {entry.channel} · {formatShortDate(entry.logicalDate)} ·{' '}
                  {formatTimePtBr(entry.createdAt)} · {entry.status}
                </span>
                <p className={styles.logBody}>{entry.body}</p>
              </div>
            ))}
          </div>
        )}

        <SectionHeader title="Camada de IA (dormente)" />
        <Card compact>
          <div className={styles.sectionCard}>
            <div className={styles.kvGrid}>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>IA configurada</span>
                <span className={styles.kvValue}>
                  {aiStatusError
                    ? 'Indisponível'
                    : aiStatus
                    ? `${aiStatus.aiConfigured ? 'Sim' : 'Não'} — ${aiStatus.aiEnabled ? 'Ativa' : 'Dormente'}`
                    : 'Verificando...'}
                </span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Modelo padrão</span>
                <span className={styles.kvValue}>
                  {aiStatus ? aiStatus.defaultModel : '—'}
                </span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Modelo lite</span>
                <span className={styles.kvValue}>
                  {aiStatus ? aiStatus.liteModel : '—'}
                </span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Flag no servidor</span>
                <span className={styles.kvValue}>
                  {aiStatus ? (aiStatus.aiEnabled ? 'true' : 'false') : '—'}
                </span>
              </div>
            </div>
            <p className={styles.channelDesc}>
              Status somente leitura de <code>/api/system/status</code>. Nenhuma feature ou chamada
              de IA está ativa na interface.
            </p>
          </div>
        </Card>
      </div>
    </>
  );
}
