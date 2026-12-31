'use client';

import React, { useEffect, useState } from 'react';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import type { PublicAiStatus } from '@/core/ai/config';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Settings.module.scss';

export function SettingsGeralView() {
  const { realClock } = useHub();
  const { authUser, logout } = useSession();
  const [aiStatus, setAiStatus] = useState<PublicAiStatus | null>(null);

  useEffect(() => {
    fetch('/api/system/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicAiStatus | null) => {
        if (data?.ok) setAiStatus(data);
      })
      .catch(() => undefined);
  }, []);

  return (
    <>
      <PageHeader title="Geral" subtitle="Conta, fuso e sessão" backHref="/ajustes" />
      <div className={styles.page}>
        <SectionHeader title="Conta atual" />
        <Card compact>
          <div className={styles.sectionCard}>
            <div className={styles.kvGrid}>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Usuário</span>
                <span className={styles.kvValue}>{authUser?.displayName ?? '—'}</span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Cargo</span>
                <span className={styles.kvValue}>{authUser?.role ?? '—'}</span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Casa</span>
                <span className={styles.kvValue}>{authUser?.inHousehold ? 'Sim' : 'Não'}</span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Relógio SP</span>
                <span className={styles.kvValue}>
                  {realClock.dateLabel.slice(0, 5)} · {realClock.timeLabel}
                </span>
              </div>
            </div>
            <p className={styles.rowDesc}>
              Virada lógica do dia fixada em 04:00 (America/Sao_Paulo).
            </p>
            <Button variant="danger" fullWidth onClick={() => void logout()}>
              Sair da sessão
            </Button>
          </div>
        </Card>

        <SectionHeader title="Camada de IA (dormente)" />
        <Card compact>
          <div className={styles.kvGrid}>
            <div className={styles.kvBox}>
              <span className={styles.kvLabel}>IA configurada</span>
              <span className={styles.kvValue}>
                {aiStatus
                  ? `${aiStatus.aiConfigured ? 'Sim' : 'Não'} — ${
                      aiStatus.aiEnabled ? 'Ativa' : 'Dormente'
                    }`
                  : 'Verificando...'}
              </span>
            </div>
            <div className={styles.kvBox}>
              <span className={styles.kvLabel}>Modelo padrão</span>
              <span className={styles.kvValue}>{aiStatus?.defaultModel ?? '—'}</span>
            </div>
            <div className={styles.kvBox}>
              <span className={styles.kvLabel}>Modelo lite</span>
              <span className={styles.kvValue}>{aiStatus?.liteModel ?? '—'}</span>
            </div>
            <div className={styles.kvBox}>
              <span className={styles.kvLabel}>Flag no servidor</span>
              <span className={styles.kvValue}>
                {aiStatus ? (aiStatus.aiEnabled ? 'true' : 'false') : '—'}
              </span>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
