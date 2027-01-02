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
import { Toggle } from '@/components/ui/Toggle';
import { HOME_HIDE_CUTOFF_CACHE_KEY, HOME_HIDE_CUTOFF_SETTING_KEY } from '@/core/home/quickShortcuts';
import styles from './Settings.module.scss';

export function SettingsGeralView() {
  const { realClock } = useHub();
  const { authUser, logout, settingsValues, saveUserSetting } = useSession();
  const [aiStatus, setAiStatus] = useState<PublicAiStatus | null>(null);
  const isAdmin = authUser?.role === 'admin';
  const showCutoffNotice = settingsValues[HOME_HIDE_CUTOFF_SETTING_KEY] !== true;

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

  async function handleToggleCutoffNotice(showNotice: boolean) {
    const hideValue = !showNotice;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(HOME_HIDE_CUTOFF_CACHE_KEY, hideValue ? 'true' : 'false');
      } catch {
        // ignore storage errors
      }
    }
    await saveUserSetting(HOME_HIDE_CUTOFF_SETTING_KEY, hideValue);
  }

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

  const roleLabel =
    authUser?.role === 'admin'
      ? 'Administrador'
      : authUser?.role === 'restricted_resident'
      ? 'Morador'
      : 'Conta pessoal';

  return (
    <>
      <PageHeader title="Geral" subtitle="Conta, fuso e preferências da Home" backHref="/ajustes" />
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
                <span className={styles.kvLabel}>Perfil</span>
                <span className={styles.kvValue}>{roleLabel}</span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Casa</span>
                <span className={styles.kvValue}>{authUser?.inHousehold ? 'Participa' : 'Não'}</span>
              </div>
              {isAdmin ? (
                <div className={styles.kvBox}>
                  <span className={styles.kvLabel}>Origem</span>
                  <span className={styles.kvValue}>
                    {authUser?.authSource === 'd1' ? 'Banco D1' : 'Bootstrap (env)'}
                  </span>
                </div>
              ) : null}
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Relógio SP</span>
                <span className={styles.kvValue}>
                  {realClock.dateLabel.slice(0, 5)} · {realClock.timeLabel}
                </span>
              </div>
            </div>
            <p className={styles.rowDesc}>
              O dia no app vira às 04:00 (horário de Brasília).
            </p>
            <Button variant="danger" fullWidth onClick={() => void logout()}>
              Sair da sessão
            </Button>
          </div>
        </Card>

        {!isAdmin ? (
          <>
            <SectionHeader title="Preferências da Home" />
            <Card compact>
              <Toggle
                checked={showCutoffNotice}
                onChange={(v) => void handleToggleCutoffNotice(v)}
                label="Mostrar aviso de virada às 04:00"
                description="Exibe uma linha discreta na madrugada informando para qual dia os registros contam."
              />
            </Card>
          </>
        ) : null}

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
              A troca direta de PIN pelo app fica disponível após o administrador ativar sua conta
              pessoal definitiva.
            </p>
          )}
        </Card>

        {isAdmin ? (
          <>
            <SectionHeader title="Status da IA" />
            <Card compact>
              <div className={styles.kvGrid}>
                <div className={styles.kvBox}>
                  <span className={styles.kvLabel}>IA configurada</span>
                  <span className={styles.kvValue}>
                    {aiStatus
                      ? `${aiStatus.aiConfigured ? 'Sim' : 'Não'} — ${
                          aiStatus.aiEnabled ? 'Ativa' : 'Em pausa'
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
          </>
        ) : null}
      </div>
    </>
  );
}
