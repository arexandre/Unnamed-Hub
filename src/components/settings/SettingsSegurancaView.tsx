'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Unlock } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import { DEFAULT_SYSTEM_POLICIES, type SystemPolicies } from '@/core/auth/policies';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './SettingsSprint6.module.scss';

interface LockoutItem {
  username: string;
  ipHash: string;
  ipHashPrefix: string;
  failedAttempts: number;
  lockedUntil: string | null;
  isLocked: boolean;
  remainingSeconds: number;
  updatedAt: string;
}

interface SystemStatusPayload {
  ai?: {
    enabledFlag?: boolean;
    geminiKeyConfigured?: boolean;
  };
  aiMasterEnabled?: boolean;
  aiHeartbeatEnabled?: boolean;
  dailyLimitPerUser?: number;
  defaultModel?: string;
  liteModel?: string;
}

export function SettingsSegurancaView() {
  const { authUser, authLoaded } = useSession();

  const [policies, setPolicies] = useState<SystemPolicies>({ ...DEFAULT_SYSTEM_POLICIES });
  const [lockouts, setLockouts] = useState<LockoutItem[]>([]);
  const [sysStatus, setSysStatus] = useState<SystemStatusPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [tone, setTone] = useState<'ok' | 'err'>('ok');

  const show = useCallback((msg: string, t: 'ok' | 'err' = 'ok') => {
    setFeedback(msg);
    setTone(t);
    window.setTimeout(() => setFeedback(''), 3600);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [pRes, lRes, sRes] = await Promise.all([
        fetch('/api/admin/policies', { cache: 'no-store' }),
        fetch('/api/admin/lockouts', { cache: 'no-store' }),
        fetch('/api/system/status', { cache: 'no-store' }),
      ]);
      if (pRes.ok) {
        const d = (await pRes.json()) as { policies?: SystemPolicies };
        if (d.policies) setPolicies(d.policies);
      }
      if (lRes.ok) {
        const d = (await lRes.json()) as { lockouts?: LockoutItem[] };
        setLockouts(d.lockouts ?? []);
      }
      if (sRes.ok) {
        const d = (await sRes.json()) as SystemStatusPayload;
        setSysStatus(d);
      }
    } catch {
      show('Erro ao carregar dados de segurança.', 'err');
    }
  }, [show]);

  useEffect(() => {
    if (authLoaded && authUser?.role === 'admin') {
      void loadAll();
    }
  }, [authLoaded, authUser?.role, loadAll]);

  if (authLoaded && authUser?.role !== 'admin') {
    return (
      <>
        <PageHeader title="Segurança" backHref="/ajustes" />
        <div className={styles.page}>
          <EmptyState
            title="Acesso restrito ao administrador"
            description="Somente contas administrativas podem editar políticas globais e desbloquear IPs."
          />
        </div>
      </>
    );
  }

  async function handleSavePolicies(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/policies', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(policies),
      });
      const d = (await res.json()) as { ok: boolean; policies?: SystemPolicies; error?: string };
      if (!res.ok || !d.ok) {
        show(d.error ?? 'Erro ao salvar políticas.', 'err');
        return;
      }
      if (d.policies) setPolicies(d.policies);
      show('Políticas globais salvas e aplicadas.');
    } catch {
      show('Sem conexão ao salvar políticas.', 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleUnlock(item: LockoutItem) {
    const res = await fetch('/api/admin/lockouts', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: item.username, ipHash: item.ipHash }),
    });
    if (res.ok) {
      show(`Desbloqueado: ${item.username}`);
      await loadAll();
    } else {
      show('Erro ao desbloquear entrada.', 'err');
    }
  }

  async function handleClearAllLockouts() {
    const res = await fetch('/api/admin/lockouts', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clearAll: true }),
    });
    if (res.ok) {
      show('Todos os lockouts foram limpos.');
      await loadAll();
    }
  }

  return (
    <>
      <PageHeader
        title="Segurança, Políticas & Lockouts"
        subtitle="Controle exclusivo do administrador"
        backHref="/ajustes/admin"
      />

      <div className={styles.page}>
        {feedback ? (
          <p className={tone === 'ok' ? styles.feedbackOk : styles.feedbackErr}>{feedback}</p>
        ) : null}

        <Card>
          <div className={styles.cardBody}>
            <SectionHeader title="Políticas globais de autenticação e IA" />
            <form onSubmit={(e) => void handleSavePolicies(e)} className={styles.form}>
              <div className={styles.row2}>
                <Input
                  id="pol-min-admin"
                  type="number"
                  min={8}
                  max={16}
                  label="PIN mínimo Admin (>= 8)"
                  value={String(policies.minPinAdmin)}
                  onChange={(e) =>
                    setPolicies((p) => ({ ...p, minPinAdmin: Number(e.target.value) || 8 }))
                  }
                />
                <Input
                  id="pol-min-user"
                  type="number"
                  min={6}
                  max={16}
                  label="PIN mínimo Usuário/Morador (>= 6)"
                  value={String(policies.minPinUser)}
                  onChange={(e) =>
                    setPolicies((p) => ({ ...p, minPinUser: Number(e.target.value) || 6 }))
                  }
                />
              </div>
              <div className={styles.row2}>
                <Input
                  id="pol-max-attempts"
                  type="number"
                  min={3}
                  max={20}
                  label="Tentativas antes do lockout"
                  value={String(policies.lockoutMaxAttempts)}
                  onChange={(e) =>
                    setPolicies((p) => ({
                      ...p,
                      lockoutMaxAttempts: Number(e.target.value) || 5,
                    }))
                  }
                />
                <Input
                  id="pol-lock-min"
                  type="number"
                  min={1}
                  max={240}
                  label="Duração do lockout (minutos)"
                  value={String(policies.lockoutDurationMinutes)}
                  onChange={(e) =>
                    setPolicies((p) => ({
                      ...p,
                      lockoutDurationMinutes: Number(e.target.value) || 15,
                    }))
                  }
                />
              </div>
              <div className={styles.row2}>
                <Input
                  id="pol-session-days"
                  type="number"
                  min={1}
                  max={90}
                  label="Duração da sessão (dias)"
                  value={String(policies.sessionDurationDays)}
                  onChange={(e) =>
                    setPolicies((p) => ({
                      ...p,
                      sessionDurationDays: Number(e.target.value) || 30,
                    }))
                  }
                />
                <Input
                  id="pol-ai-limit"
                  type="number"
                  min={1}
                  max={200}
                  label="Cota diária de IA por usuário"
                  value={String(policies.ai_daily_limit_per_user)}
                  onChange={(e) =>
                    setPolicies((p) => ({
                      ...p,
                      ai_daily_limit_per_user: Number(e.target.value) || 12,
                    }))
                  }
                />
              </div>

              <Toggle
                checked={policies.ai_master_enabled}
                onChange={(checked) =>
                  setPolicies((p) => ({ ...p, ai_master_enabled: checked }))
                }
                label="Kill-switch Master da IA (ai_master_enabled)"
                description="Quando desligado, nenhuma chamada ao Gemini é disparada para nenhum usuário."
              />

              <Toggle
                checked={policies.ai_heartbeat_enabled}
                onChange={(checked) =>
                  setPolicies((p) => ({ ...p, ai_heartbeat_enabled: checked }))
                }
                label="Execução automática do Cron Heartbeat (ai_heartbeat_enabled)"
                description="Permite que rotinas agendadas rodem fora de janelas de sono, trabalho ou viagem."
              />

              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar políticas'}
              </Button>
            </form>
          </div>
        </Card>

        <Card>
          <div className={styles.cardBody}>
            <SectionHeader
              title="Lockouts ativos e falhas recentes"
              action={
                lockouts.length > 0 ? (
                  <Button size="sm" variant="secondary" onClick={() => void handleClearAllLockouts()}>
                    Limpar todos
                  </Button>
                ) : null
              }
            />
            {lockouts.length === 0 ? (
              <p className={styles.muted}>Nenhum IP ou usuário bloqueado no momento.</p>
            ) : (
              <div className={styles.itemList}>
                {lockouts.map((item) => (
                  <div key={`${item.username}-${item.ipHash}`} className={styles.itemRow}>
                    <div className={styles.itemInfo}>
                      <span className={styles.itemTitle}>
                        {item.username}{' '}
                        <span
                          className={`${styles.badge} ${
                            item.isLocked ? styles.badgeRed : styles.badgeAmber
                          }`}
                        >
                          {item.isLocked
                            ? `Bloqueado (${Math.ceil(item.remainingSeconds / 60)} min)`
                            : `${item.failedAttempts} falha(s)`}
                        </span>
                      </span>
                      <span className={styles.itemMeta}>IP Hash: {item.ipHashPrefix}…</span>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleUnlock(item)}
                    >
                      <Unlock size={14} strokeWidth={1.75} />
                      <span>Desbloquear</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card>
          <div className={styles.cardBody}>
            <SectionHeader title="Diagnóstico consolidado (Sistema, IA & Anti-SEO)" />
            <div className={styles.diagGrid}>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>AI_FEATURES_ENABLED</span>
                <span className={styles.diagValue}>
                  {sysStatus?.ai?.enabledFlag ? 'Ativa' : 'Desativada (false)'}
                </span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>GEMINI_API_KEY</span>
                <span className={styles.diagValue}>
                  {sysStatus?.ai?.geminiKeyConfigured ? 'Configurada' : 'Ausente'}
                </span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>Modelos ativos</span>
                <span className={styles.diagValue}>
                  {sysStatus?.defaultModel ?? '—'} / {sysStatus?.liteModel ?? '—'}
                </span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>Política Anti-SEO</span>
                <span className={styles.diagValue}>noindex / nofollow</span>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
