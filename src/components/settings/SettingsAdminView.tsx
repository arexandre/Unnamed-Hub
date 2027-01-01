'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { AuthRole, AuthUser } from '@/core/auth/types';
import { useSession } from '@/core/SessionProvider';
import { SETTINGS_CATALOG } from '@/core/settings/catalog';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './Settings.module.scss';

interface JobRunLog {
  id: string;
  job_id: string | null;
  action_type: string;
  trigger_source: string;
  status: string;
  summary: string;
  ran_at: string;
}

export function SettingsAdminView() {
  const { authUser, authLoaded } = useSession();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [logs, setLogs] = useState<JobRunLog[]>([]);
  const [feedback, setFeedback] = useState('');

  // Admin lock/override form
  const [settingKey, setSettingKey] = useState('gamification.ai_missions_enabled');
  const [layer, setLayer] = useState<'admin_global' | 'admin_user_override'>('admin_global');
  const [targetUserId, setTargetUserId] = useState('');
  const [settingVal, setSettingVal] = useState('false');
  const [lockedByAdmin, setLockedByAdmin] = useState(true);

  const loadAdminData = useCallback(async () => {
    try {
      const [uRes, lRes] = await Promise.all([
        fetch('/api/admin/users', { cache: 'no-store' }),
        fetch('/api/cron/heartbeat', { cache: 'no-store' }),
      ]);
      if (uRes.ok) {
        const d = (await uRes.json()) as { users?: AuthUser[] };
        const list = d.users ?? [];
        setUsers(list);
        if (!targetUserId && list[0]) setTargetUserId(list[0].id);
      }
      if (lRes.ok) {
        const d = (await lRes.json()) as { logs?: JobRunLog[] };
        setLogs(d.logs ?? []);
      }
    } catch {
      // Ignore offline errors.
    }
  }, [targetUserId]);

  useEffect(() => {
    if (authUser?.role === 'admin') {
      void loadAdminData();
    }
  }, [authUser?.role, loadAdminData]);

  function show(msg: string) {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  }

  async function updateUser(
    id: string,
    patch: Partial<Pick<AuthUser, 'role' | 'inHousehold' | 'aiEnabled' | 'aiDailyLimit'>>
  ) {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = (await res.json()) as { user?: AuthUser };
      if (data.user) {
        setUsers((prev) => prev.map((u) => (u.id === id ? data.user! : u)));
        show('Permissões atualizadas no D1.');
      }
    }
  }

  async function handleSaveAdminSetting(e: React.FormEvent) {
    e.preventDefault();
    let parsedValue: unknown = settingVal;
    try {
      parsedValue = JSON.parse(settingVal);
    } catch {
      parsedValue = settingVal;
    }

    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        layer,
        userId: layer === 'admin_user_override' ? targetUserId : undefined,
        key: settingKey,
        value: parsedValue,
        lockedByAdmin,
      }),
    });
    if (res.ok) {
      show('Trava/override salvo na cascata.');
    } else {
      const d = (await res.json()) as { error?: string };
      show(d.error ?? 'Erro ao salvar.');
    }
  }

  async function handleRunHeartbeat() {
    const res = await fetch('/api/cron/heartbeat', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { checkedJobs: number; executedJobs: number };
      show(`Heartbeat executado: ${data.checkedJobs} ativo(s), ${data.executedJobs} vencido(s).`);
      await loadAdminData();
    } else {
      show('Erro ao executar heartbeat.');
    }
  }

  if (authLoaded && authUser?.role !== 'admin') {
    return (
      <>
        <PageHeader title="Admin" backHref="/ajustes" />
        <div className={styles.page}>
          <EmptyState
            title="Acesso restrito"
            description="Esta área está disponível apenas para administradores."
            action={
              <Link href="/ajustes">
                <Button variant="primary">Voltar</Button>
              </Link>
            }
          />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Admin"
        subtitle="Usuários, travas e Heartbeat Cron"
        backHref="/ajustes"
      />
      <div className={`${styles.page} ${styles.pageReading}`}>
        {feedback ? <p className={`${styles.feedback} ${styles.toneOk}`}>{feedback}</p> : null}

        <SectionHeader title="Usuários no D1 (sem alterar PIN)" />
        {users.length === 0 ? (
          <EmptyState
            title="Nenhum usuário sincronizado"
            description="Usuários aparecem aqui após o primeiro login válido via Secrets."
          />
        ) : (
          <div className={styles.cardsGrid}>
            {users.map((u) => (
              <Card key={u.id} compact>
                <div className={styles.sectionCard}>
                  <div className={styles.userHeader}>
                    <div>
                      <p className={styles.logTitle}>{u.displayName}</p>
                      <p className={styles.logMeta}>@{u.username}</p>
                    </div>
                    <span
                      className={`${styles.metaTag} ${
                        u.role === 'admin' ? styles.metaTagAdmin : ''
                      }`}
                    >
                      {u.role}
                    </span>
                  </div>

                  <Select
                    id={`role-${u.id}`}
                    label="Cargo"
                    value={u.role}
                    onChange={(e) =>
                      void updateUser(u.id, { role: e.target.value as AuthRole })
                    }
                  >
                    <option value="admin">admin</option>
                    <option value="full_user">full_user</option>
                    <option value="restricted_resident">restricted_resident</option>
                  </Select>

                  <Toggle
                    checked={u.inHousehold}
                    onChange={(v) => void updateUser(u.id, { inHousehold: v })}
                    label="Pertence à casa (in_household)"
                    description="Habilita escopo doméstico compartilhado."
                  />

                  <Toggle
                    checked={u.aiEnabled}
                    onChange={(v) => void updateUser(u.id, { aiEnabled: v })}
                    label="IA habilitada (ai_enabled)"
                    description={`Limite diário: ${u.aiDailyLimit} chamada(s)`}
                  />
                </div>
              </Card>
            ))}
          </div>
        )}

        <SectionHeader title="Travas e cascata (locked_by_admin)" />
        <Card compact>
          <form className={styles.form} onSubmit={handleSaveAdminSetting}>
            <Select
              id="adm-layer"
              label="Camada"
              value={layer}
              onChange={(e) =>
                setLayer(e.target.value as 'admin_global' | 'admin_user_override')
              }
            >
              <option value="admin_global">admin_global</option>
              <option value="admin_user_override">admin_user_override</option>
            </Select>

            {layer === 'admin_user_override' ? (
              <Select
                id="adm-user"
                label="Usuário alvo"
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName} (@{u.username})
                  </option>
                ))}
              </Select>
            ) : null}

            <Select
              id="adm-key"
              label="Chave de configuração"
              value={settingKey}
              onChange={(e) => setSettingKey(e.target.value)}
            >
              {SETTINGS_CATALOG.filter((c) => c.defaultValue !== null).map((c) => (
                <option key={c.key} value={c.key}>
                  {c.key}
                </option>
              ))}
            </Select>

            <Input
              id="adm-val"
              label="Valor (JSON)"
              value={settingVal}
              onChange={(e) => setSettingVal(e.target.value)}
              placeholder='Ex.: true, false, 4'
            />

            <Toggle
              checked={lockedByAdmin}
              onChange={setLockedByAdmin}
              label="Travar para o usuário (locked_by_admin)"
              description="Impede sobrescrita pela camada user_pref."
            />

            <Button type="submit" variant="primary" size="sm" fullWidth>
              Aplicar na cascata
            </Button>
          </form>
        </Card>

        <SectionHeader title="Heartbeat Cron" />
        <Card compact>
          <div className={styles.sectionCard}>
            <p className={styles.rowDesc}>
              Agendamento: <code>*/30 * * * *</code> em <code>custom-worker.ts</code>. Respeita{' '}
              <code>AI_FEATURES_ENABLED=false</code>.
            </p>
            <Button variant="primary" size="sm" fullWidth onClick={() => void handleRunHeartbeat()}>
              Executar Heartbeat agora
            </Button>
          </div>
        </Card>

        <SectionHeader title="Logs recentes (job_run_logs)" />
        {logs.length === 0 ? (
          <EmptyState
            title="Sem execuções registradas"
            description="Toque no botão acima para testar o batimento."
          />
        ) : (
          <div className={styles.list}>
            {logs.map((log) => (
              <div key={log.id} className={styles.logRow}>
                <span className={styles.logTitle}>
                  {log.action_type} · {log.status}
                </span>
                <span className={styles.logMeta}>
                  {log.trigger_source} · {log.ran_at}
                </span>
                <p className={styles.logBody}>{log.summary}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
