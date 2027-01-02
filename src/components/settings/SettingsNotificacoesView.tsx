'use client';

import React, { useMemo, useState } from 'react';
import { Copy, Send } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import {
  buildDailyTelegramSummary,
  buildWeeklyEmailSummary,
  localNotificationDispatcher,
} from '@/core/notifications';
import { formatShortDate, formatTimePtBr } from '@/core/time';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Settings.module.scss';

export function SettingsNotificacoesView() {
  const {
    state,
    logicalToday,
    streak,
    dispatchNotification,
    clearNotificationLogs,
  } = useHub();
  const [msg, setMsg] = useState('');

  const adapters = useMemo(() => localNotificationDispatcher.listAdapters(), []);
  const telegramText = useMemo(
    () => buildDailyTelegramSummary(state, streak, logicalToday),
    [state, streak, logicalToday]
  );
  const emailText = useMemo(
    () => buildWeeklyEmailSummary(state, streak, logicalToday),
    [state, streak, logicalToday]
  );

  function show(text: string) {
    setMsg(text);
    window.setTimeout(() => setMsg(''), 2500);
  }

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      show('Texto copiado.');
    } catch {
      show('Cópia indisponível neste navegador.');
    }
  }

  return (
    <>
      <PageHeader
        title="Notificações"
        subtitle="Telegram, resumos por e-mail e canais em breve"
        backHref="/ajustes"
      />
      <div className={`${styles.page} ${styles.pageReading}`}>
        {msg ? <p className={`${styles.feedback} ${styles.toneOk}`}>{msg}</p> : null}

        <div className={styles.cardsGrid}>
          <Card>
            <div className={styles.sectionCard}>
              <div className={styles.userHeader}>
                <span className={styles.logTitle}>Telegram (1 bot · principal)</span>
                <span className={styles.metaTag}>Simulado</span>
              </div>
              <p className={styles.rowDesc}>{adapters[0].description}</p>
              <pre className={styles.previewBox}>{telegramText}</pre>
              <div className={styles.btnGrid}>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    dispatchNotification({
                      channel: 'telegram',
                      subject: 'Resumo diário do Hub',
                      body: telegramText,
                    });
                    show('Envio simulado registrado.');
                  }}
                >
                  <Send size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Simular envio</span>
                </Button>
                <Button size="sm" onClick={() => void handleCopy(telegramText)}>
                  <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Copiar</span>
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <div className={styles.sectionCard}>
              <div className={styles.userHeader}>
                <span className={styles.logTitle}>E-mail (Google Apps Script)</span>
                <span className={styles.metaTag}>Simulado</span>
              </div>
              <p className={styles.rowDesc}>{adapters[1].description}</p>
              <pre className={styles.previewBox}>{emailText}</pre>
              <div className={styles.btnGrid}>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    dispatchNotification({
                      channel: 'email_apps_script',
                      subject: 'Resumo semanal (Apps Script)',
                      body: emailText,
                    });
                    show('Resumo simulado registrado.');
                  }}
                >
                  <Send size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Simular envio</span>
                </Button>
                <Button size="sm" onClick={() => void handleCopy(emailText)}>
                  <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Copiar</span>
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <Card subtle>
          <div className={styles.sectionCard}>
            <div className={styles.userHeader}>
              <span className={styles.logTitle}>WhatsApp (em breve)</span>
              <span className={styles.metaTag}>Em breve</span>
            </div>
            <p className={styles.rowDesc}>
              O envio automático pelo WhatsApp será liberado em uma próxima atualização.
            </p>
            <Button size="sm" fullWidth disabled>
              Em breve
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
            description="As prévias simuladas aparecerão aqui."
          />
        ) : (
          <div className={styles.list}>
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
      </div>
    </>
  );
}
