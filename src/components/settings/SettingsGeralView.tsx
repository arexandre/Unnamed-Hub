'use client';

import React, { useEffect, useState } from 'react';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import type { PublicAiStatus } from '@/core/ai/config';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Settings.module.scss';

export function SettingsGeralView() {
  const { realClock } = useHub();
  const { authUser, logout } = useSession();
  const [aiStatus, setAiStatus] = useState<PublicAiStatus | null>(null);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinMsg, setPinMsg] = useState('');
  const [pinError, setPinError] = useState('');

  useEffect(() => {
    fetch('/api/system/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicAiStatus | null) => {
        if (data?.ok) setAiStatus(data);
      })
      .catch(() => undefined);
  }, []);

  async function handleChangePin(e: React.FormEvent) {
    e.preventDefault();
    setPinMsg('');
    setPinError('');
    if (newPin !== confirmPin) {
      setPinError('A confirmação não confere com o novo PIN.');
      return;
    }
    setPinBusy(true);
    try {
      const res = await fetch('/api/auth/change-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPin, newPin }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setPinError(json.error ?? 'Erro ao alterar PIN.');
        return;
      }
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinMsg('PIN alterado com sucesso.');
    } catch {
      setPinError('Sem conexão com o servidor.');
    } finally {
      setPinBusy(false);
    }
  }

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
                <span className={styles.kvLabel}>Origem</span>
                <span className={styles.kvValue}>
                  {authUser?.authSource === 'd1' ? 'Banco D1' : 'Bootstrap (env)'}
                </span>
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

        <SectionHeader title="Alterar meu PIN" />
        <Card compact>
          {authUser?.authSource === 'd1' ? (
            <form className={styles.form} onSubmit={(e) => void handleChangePin(e)}>
              {pinMsg ? <p className={`${styles.feedback} ${styles.toneOk}`}>{pinMsg}</p> : null}
              {pinError ? (
                <p className={`${styles.feedback} ${styles.toneAlert}`}>{pinError}</p>
              ) : null}
              <Input
                id="cur-pin"
                type="password"
                inputMode="numeric"
                label="PIN atual"
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                required
              />
              <Input
                id="new-pin"
                type="password"
                inputMode="numeric"
                label={
                  authUser.role === 'admin'
                    ? 'Novo PIN (mín. 8 dígitos)'
                    : 'Novo PIN (mín. 6 dígitos)'
                }
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                required
              />
              <Input
                id="confirm-pin"
                type="password"
                inputMode="numeric"
                label="Confirmar novo PIN"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                required
              />
              <Button type="submit" variant="primary" size="sm" fullWidth disabled={pinBusy}>
                {pinBusy ? 'Salvando...' : 'Atualizar PIN'}
              </Button>
            </form>
          ) : (
            <p className={styles.rowDesc}>
              Esta conta está usando credencial de bootstrap (env). Crie uma conta definitiva em
              Ajustes &gt; Admin para alterar o PIN diretamente pelo app.
            </p>
          )}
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
              <span className={styles.kvLabel}>Status</span>
              <span className={styles.kvValue}>
                {aiStatus ? (aiStatus.aiEnabled ? 'Ativa' : 'Em pausa') : '—'}
              </span>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
