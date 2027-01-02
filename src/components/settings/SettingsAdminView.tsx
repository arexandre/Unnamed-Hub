'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { D1AuthRole } from '@/core/auth/d1AuthRules';
import {
  ALL_PERMISSION_MODULES,
  DEFAULT_ALLOWED_MODULES,
  PERMISSION_MODULE_LABELS,
  type PermissionModuleKey,
} from '@/core/auth/policies';
import type { AuthUser } from '@/core/auth/types';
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

interface D1AdminUser {
  id: string;
  username: string;
  displayName: string;
  role: D1AuthRole;
  inHousehold: boolean;
  isActive: boolean;
  aiEnabled: boolean;
  aiDailyLimit: number;
  allowedModules?: PermissionModuleKey[];
  createdAt: string;
  updatedAt: string;
  source: 'd1';
}

interface EnvBootstrapUser {
  id: string;
  username: string;
  displayName: string;
  role: string;
  inHousehold: boolean;
  source: 'env';
  shadowedByD1: boolean;
}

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
  const [d1Users, setD1Users] = useState<D1AdminUser[]>([]);
  const [envUsers, setEnvUsers] = useState<EnvBootstrapUser[]>([]);
  const [legacyUsers, setLegacyUsers] = useState<AuthUser[]>([]);
  const [hasActiveD1Admin, setHasActiveD1Admin] = useState(false);
  const [hasEnvSecret, setHasEnvSecret] = useState(false);
  const [logs, setLogs] = useState<JobRunLog[]>([]);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'alert'>('ok');

  // Create D1 user form
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRole, setNewRole] = useState<D1AuthRole>('user');
  const [newInHousehold, setNewInHousehold] = useState(false);
  const [newAiEnabled, setNewAiEnabled] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [newAllowedModules, setNewAllowedModules] = useState<PermissionModuleKey[]>([
    ...DEFAULT_ALLOWED_MODULES,
  ]);
  const [creating, setCreating] = useState(false);
  const [aiLimitDrafts, setAiLimitDrafts] = useState<Record<string, string>>({});

  // Per-user reset PIN & delete confirmation
  const [pinResetId, setPinResetId] = useState<string | null>(null);
  const [pinResetVal, setPinResetVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Admin lock/override form
  const [settingKey, setSettingKey] = useState('gamification.ai_missions_enabled');
  const [layer, setLayer] = useState<'admin_global' | 'admin_user_override'>('admin_global');
  const [targetUserId, setTargetUserId] = useState('');
  const [settingVal, setSettingVal] = useState('false');
  const [lockedByAdmin, setLockedByAdmin] = useState(true);

  const show = useCallback((msg: string, tone: 'ok' | 'alert' = 'ok') => {
    setFeedback(msg);
    setFeedbackTone(tone);
    window.setTimeout(() => setFeedback(''), 4000);
  }, []);

  const loadAdminData = useCallback(async () => {
    try {
      const [uRes, lRes] = await Promise.all([
        fetch('/api/admin/users', { cache: 'no-store' }),
        fetch('/api/cron/heartbeat', { cache: 'no-store' }),
      ]);
      if (uRes.ok) {
        const d = (await uRes.json()) as {
          d1Users?: D1AdminUser[];
          envUsers?: EnvBootstrapUser[];
          users?: AuthUser[];
          hasActiveD1Admin?: boolean;
          hasEnvSecret?: boolean;
        };
        setD1Users(d.d1Users ?? []);
        setEnvUsers(d.envUsers ?? []);
        const list = d.users ?? [];
        setLegacyUsers(list);
        setHasActiveD1Admin(Boolean(d.hasActiveD1Admin));
        setHasEnvSecret(Boolean(d.hasEnvSecret));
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

  async function handleCreateD1User(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername,
          displayName: newDisplayName,
          role: newRole,
          inHousehold: newInHousehold,
          aiEnabled: newAiEnabled,
          pin: newPin,
          allowedModules: newRole === 'user' ? newAllowedModules : undefined,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        show(json.error ?? 'Erro ao criar usuário.', 'alert');
        return;
      }
      setNewUsername('');
      setNewDisplayName('');
      setNewPin('');
      setNewRole('user');
      setNewInHousehold(false);
      setNewAiEnabled(false);
      setNewAllowedModules([...DEFAULT_ALLOWED_MODULES]);
      show('Usuário criado no banco D1.');
      await loadAdminData();
    } catch {
      show('Sem conexão ao criar usuário.', 'alert');
    } finally {
      setCreating(false);
    }
  }

  async function patchD1User(
    id: string,
    patch: Partial<{
      displayName: string;
      role: D1AuthRole;
      inHousehold: boolean;
      isActive: boolean;
      aiEnabled: boolean;
      aiDailyLimit: number;
      newPin: string;
      allowedModules: PermissionModuleKey[];
    }>
  ) {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        show(json.error ?? 'Erro ao atualizar usuário.', 'alert');
        return false;
      }
      show(patch.newPin ? 'PIN redefinido com sucesso.' : 'Usuário atualizado no D1.');
      await loadAdminData();
      return true;
    } catch {
      show('Sem conexão ao atualizar usuário.', 'alert');
      return false;
    }
  }

  async function handleDeleteD1User(id: string) {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        show(json.error ?? 'Não foi possível excluir o usuário.', 'alert');
        return;
      }
      setConfirmDeleteId(null);
      show('Usuário removido do banco D1.');
      await loadAdminData();
    } catch {
      show('Sem conexão ao excluir usuário.', 'alert');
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
      show(d.error ?? 'Erro ao salvar.', 'alert');
    }
  }

  async function handleRunHeartbeat() {
    const res = await fetch('/api/cron/heartbeat', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { checkedJobs: number; executedJobs: number };
      show(`Heartbeat executado: ${data.checkedJobs} ativo(s), ${data.executedJobs} vencido(s).`);
      await loadAdminData();
    } else {
      show('Erro ao executar heartbeat.', 'alert');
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
        subtitle="Usuários no D1, travas e Heartbeat Cron"
        backHref="/ajustes"
      />
      <div className={`${styles.page} ${styles.pageReading}`}>
        {feedback ? (
          <p className={`${styles.feedback} ${feedbackTone === 'alert' ? styles.toneAlert : styles.toneOk}`}>
            {feedback}
          </p>
        ) : null}

        {hasActiveD1Admin ? (
          <p className={`${styles.feedback} ${styles.toneShield}`}>
            Admin definitivo salvo no banco.{' '}
            {hasEnvSecret
              ? 'Após testar o login com a nova conta, você já pode remover o segredo AUTH_USERS_SECRET na Cloudflare.'
              : 'Autenticação rodando 100% pelo banco D1 (sem AUTH_USERS_SECRET).'}
          </p>
        ) : null}

        <SectionHeader title="Criar novo usuário no D1" />
        <Card compact>
          <form className={styles.form} onSubmit={(e) => void handleCreateD1User(e)}>
            <div className={styles.kvGrid}>
              <Input
                id="new-user-username"
                label="Usuário (minúsculas)"
                placeholder="ex.: alex"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                required
              />
              <Input
                id="new-user-display"
                label="Nome de exibição"
                placeholder="ex.: Alex"
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                required
              />
            </div>

            <div className={styles.kvGrid}>
              <Select
                id="new-user-role"
                label="Cargo"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as D1AuthRole)}
              >
                <option value="admin">admin (PIN ≥ 8)</option>
                <option value="user">user (PIN ≥ 6)</option>
                <option value="restricted_resident">restricted_resident (PIN ≥ 6)</option>
              </Select>
              <Input
                id="new-user-pin"
                type="password"
                inputMode="numeric"
                label={newRole === 'admin' ? 'PIN (mín. 8 dígitos)' : 'PIN (mín. 6 dígitos)'}
                placeholder="Somente números"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                required
              />
            </div>

            <Toggle
              checked={newInHousehold}
              onChange={setNewInHousehold}
              label="Pertence à casa (in_household)"
              description="Permite acessar a Inara compartilhada."
            />

            <Toggle
              checked={newAiEnabled}
              onChange={setNewAiEnabled}
              label="IA ativa para esta conta"
              description="Libera Central IA, Chat da Inara e sugestões com Gemini."
            />

            {newRole === 'user' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                <span className={styles.logMeta}>Módulos liberados para este usuário:</span>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
                    gap: '6px',
                  }}
                >
                  {ALL_PERMISSION_MODULES.map((modKey) => {
                    const checked = newAllowedModules.includes(modKey);
                    return (
                      <label
                        key={modKey}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontSize: 'var(--text-xs)',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewAllowedModules((prev) =>
                              prev.includes(modKey)
                                ? prev.filter((m) => m !== modKey)
                                : [...prev, modKey]
                            )
                          }
                        />
                        {PERMISSION_MODULE_LABELS[modKey]}
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <Button type="submit" variant="primary" size="sm" fullWidth disabled={creating}>
              {creating ? 'Criando...' : 'Criar usuário no banco'}
            </Button>
          </form>
        </Card>

        <Card compact>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 'var(--space-3)',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <p className={styles.logTitle}>Políticas de Segurança &amp; Lockouts</p>
              <p className={styles.logMeta}>
                PIN mínimo, tentativas de login, sessão e desbloqueio de IPs.
              </p>
            </div>
            <Link href="/ajustes/seguranca">
              <Button size="sm" variant="secondary">
                Abrir Segurança
              </Button>
            </Link>
          </div>
        </Card>

        <SectionHeader title={`Usuários no D1 (${d1Users.length})`} />
        {d1Users.length === 0 ? (
          <EmptyState
            title="Nenhum usuário salvo no D1 ainda"
            description="Crie acima sua conta admin definitiva para aposentar o AUTH_USERS_SECRET."
          />
        ) : (
          <div className={styles.cardsGrid}>
            {d1Users.map((u) => (
              <Card key={u.id} compact>
                <div className={styles.sectionCard}>
                  <div className={styles.userHeader}>
                    <div>
                      <p className={styles.logTitle}>{u.displayName}</p>
                      <p className={styles.logMeta}>
                        @{u.username} · {u.isActive ? 'Ativo' : 'Desativado'}
                      </p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span
                        className={`${styles.metaTag} ${
                          u.aiEnabled ? styles.toneOk : ''
                        }`}
                      >
                        {u.aiEnabled ? 'IA ativa' : 'IA inativa'}
                      </span>
                      <span
                        className={`${styles.metaTag} ${
                          u.role === 'admin' ? styles.metaTagAdmin : ''
                        }`}
                      >
                        {u.role}
                      </span>
                    </div>
                  </div>

                  <Select
                    id={`role-${u.id}`}
                    label="Cargo"
                    value={u.role}
                    onChange={(e) =>
                      void patchD1User(u.id, { role: e.target.value as D1AuthRole })
                    }
                  >
                    <option value="admin">admin</option>
                    <option value="user">user</option>
                    <option value="restricted_resident">restricted_resident</option>
                  </Select>

                  <Toggle
                    checked={u.isActive}
                    onChange={(v) => void patchD1User(u.id, { isActive: v })}
                    label="Conta ativa"
                    description="Desativar encerra imediatamente a sessão do usuário."
                  />

                  <Toggle
                    checked={u.inHousehold}
                    onChange={(v) => void patchD1User(u.id, { inHousehold: v })}
                    label="Pertence à casa (in_household)"
                    description="Habilita escopo doméstico compartilhado."
                  />

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      paddingTop: '6px',
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <Toggle
                      checked={u.aiEnabled}
                      onChange={(v) => void patchD1User(u.id, { aiEnabled: v })}
                      label="IA ativa (ai_enabled)"
                      description={`Limite diário: ${
                        u.aiDailyLimit > 0
                          ? `${u.aiDailyLimit} chamada(s)`
                          : 'Padrão global do sistema'
                      }`}
                    />
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
                      <div style={{ flex: 1 }}>
                        <Input
                          id={`ai-limit-${u.id}`}
                          type="number"
                          min={0}
                          max={500}
                          label="Limite diário de IA (0 = global)"
                          value={aiLimitDrafts[u.id] ?? String(u.aiDailyLimit)}
                          onChange={(e) =>
                            setAiLimitDrafts((prev) => ({
                              ...prev,
                              [u.id]: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const parsed = Number(aiLimitDrafts[u.id] ?? u.aiDailyLimit);
                          if (!Number.isFinite(parsed) || parsed < 0 || parsed > 500) {
                            show('Informe um limite entre 0 e 500.', 'alert');
                            return;
                          }
                          void patchD1User(u.id, { aiDailyLimit: Math.round(parsed) });
                        }}
                      >
                        Salvar
                      </Button>
                    </div>
                  </div>

                  {u.role === 'user' ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        paddingTop: '6px',
                        borderTop: '1px solid var(--border)',
                      }}
                    >
                      <span className={styles.logMeta}>Módulos liberados</span>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                          gap: '5px',
                        }}
                      >
                        {ALL_PERMISSION_MODULES.map((modKey) => {
                          const currentMods = u.allowedModules ?? DEFAULT_ALLOWED_MODULES;
                          const checked = currentMods.includes(modKey);
                          return (
                            <label
                              key={modKey}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontSize: 'var(--text-xs)',
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = checked
                                    ? currentMods.filter((m) => m !== modKey)
                                    : [...currentMods, modKey];
                                  void patchD1User(u.id, { allowedModules: next });
                                }}
                              />
                              {PERMISSION_MODULE_LABELS[modKey]}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {pinResetId === u.id ? (
                    <div className={styles.form}>
                      <Input
                        id={`reset-pin-${u.id}`}
                        type="password"
                        inputMode="numeric"
                        label={`Novo PIN (${u.role === 'admin' ? 'mín. 8' : 'mín. 6'} dígitos)`}
                        value={pinResetVal}
                        onChange={(e) => setPinResetVal(e.target.value.replace(/\D/g, ''))}
                      />
                      <div className={styles.btnGrid}>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            void patchD1User(u.id, { newPin: pinResetVal }).then((ok) => {
                              if (ok) {
                                setPinResetId(null);
                                setPinResetVal('');
                              }
                            });
                          }}
                        >
                          Salvar PIN
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setPinResetId(null);
                            setPinResetVal('');
                          }}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  ) : confirmDeleteId === u.id ? (
                    <div className={styles.confirmBox}>
                      <p className={styles.confirmText}>
                        Excluir @{u.username} do banco de autenticação?
                      </p>
                      <div className={styles.btnGrid}>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void handleDeleteD1User(u.id)}
                        >
                          Confirmar
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className={styles.btnGrid}>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setPinResetId(u.id);
                          setPinResetVal('');
                        }}
                      >
                        Redefinir PIN
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setConfirmDeleteId(u.id)}
                      >
                        Excluir
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}

        {envUsers.length > 0 ? (
          <>
            <SectionHeader title="Contas Bootstrap (env)" />
            <div className={styles.list}>
              {envUsers.map((eu) => {
                const legacyMatch = legacyUsers.find(
                  (lu) => lu.id === eu.id || lu.username.toLowerCase() === eu.username.toLowerCase()
                );
                return (
                  <div key={`env-${eu.id}-${eu.username}`} className={styles.logRow}>
                    <div className={styles.userHeader}>
                      <div>
                        <span className={styles.logTitle}>
                          {eu.displayName} (@{eu.username})
                        </span>
                        <p className={styles.logMeta}>
                          {eu.role}
                          {eu.shadowedByD1
                            ? ' · Substituída pela conta do D1'
                            : ' · Fallback ativo enquanto existir no env'}
                        </p>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {!eu.shadowedByD1 && legacyMatch ? (
                          <span className={`${styles.metaTag} ${legacyMatch.aiEnabled ? styles.toneOk : ''}`}>
                            {legacyMatch.aiEnabled ? 'IA ativa' : 'IA inativa'}
                          </span>
                        ) : null}
                        <span className={styles.metaTag}>Bootstrap (env)</span>
                      </div>
                    </div>
                    {!eu.shadowedByD1 && legacyMatch ? (
                      <div style={{ marginTop: '8px' }}>
                        <Toggle
                          checked={legacyMatch.aiEnabled}
                          onChange={(v) => void patchD1User(legacyMatch.id, { aiEnabled: v })}
                          label="IA ativa (ai_enabled)"
                          description={`Limite diário: ${
                            legacyMatch.aiDailyLimit > 0
                              ? `${legacyMatch.aiDailyLimit} chamada(s)`
                              : 'Padrão global do sistema'
                          }`}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </>
        ) : null}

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
                {legacyUsers.map((u) => (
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
              Agendamento: <code>*/30 * * * *</code> em <code>custom-worker.ts</code>. Respeita a
              pausa da IA.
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
