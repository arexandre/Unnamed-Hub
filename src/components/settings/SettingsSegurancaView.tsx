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

interface TelegramBotLogRow {
  id: string;
  level: string;
  category: string;
  message: string;
  created_at: string;
}

interface TelegramDebugStatus {
  botTokenConfigured: boolean;
  webhookSecretConfigured: boolean;
  botUsername?: string | null;
  botName?: string | null;
  expectedWebhookUrl?: string;
  webhookMatchesOrigin?: boolean;
  webhookUrl?: string | null;
  hasCustomCertificate?: boolean;
  pendingUpdateCount?: number;
  lastErrorDate?: number | null;
  lastErrorMessage?: string | null;
  ipAddress?: string | null;
  telegramApiError?: string | null;
  linkedResidents?: Array<{
    userId: string;
    displayName: string;
    telegramUsername: string;
  }>;
  logs: TelegramBotLogRow[];
}

export function SettingsSegurancaView() {
  const { authUser, authLoaded } = useSession();

  const [policies, setPolicies] = useState<SystemPolicies>({ ...DEFAULT_SYSTEM_POLICIES });
  const [lockouts, setLockouts] = useState<LockoutItem[]>([]);
  const [sysStatus, setSysStatus] = useState<SystemStatusPayload | null>(null);
  const [tgStatus, setTgStatus] = useState<TelegramDebugStatus | null>(null);
  const [tgLevelFilter, setTgLevelFilter] = useState('');
  const [tgCategoryFilter, setTgCategoryFilter] = useState('');
  const [tgRegistering, setTgRegistering] = useState(false);
  const [tgTestUserId, setTgTestUserId] = useState('');
  const [tgTestingSend, setTgTestingSend] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [tone, setTone] = useState<'ok' | 'err'>('ok');

  const [integDiag, setIntegDiag] = useState<{
    secrets: Record<string, boolean>;
    counts: { foods: number; shoppingStaples: number; skincareProducts: number; exercises: number };
  } | null>(null);
  const [pingResults, setPingResults] = useState<
    Record<string, { ok: boolean; latencyMs: number; status: number | null }>
  >({});
  const [pingBusy, setPingBusy] = useState(false);
  const [seedBusy, setSeedBusy] = useState(false);

  const show = useCallback((msg: string, t: 'ok' | 'err' = 'ok') => {
    setFeedback(msg);
    setTone(t);
    window.setTimeout(() => setFeedback(''), 3600);
  }, []);

  const loadTgStatus = useCallback(async (level: string, category: string) => {
    const params = new URLSearchParams();
    if (level) params.set('level', level);
    if (category) params.set('category', category);
    const res = await fetch(`/api/admin/inara/telegram/status?${params.toString()}`, {
      cache: 'no-store',
    });
    if (res.ok) {
      const d = (await res.json()) as TelegramDebugStatus;
      setTgStatus(d);
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [pRes, lRes, sRes, iRes] = await Promise.all([
        fetch('/api/admin/policies', { cache: 'no-store' }),
        fetch('/api/admin/lockouts', { cache: 'no-store' }),
        fetch('/api/system/status', { cache: 'no-store' }),
        fetch('/api/admin/integrations/ping', { cache: 'no-store' }),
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
      if (iRes.ok) {
        const d = (await iRes.json()) as {
          ok?: boolean;
          secrets?: Record<string, boolean>;
          counts?: { foods: number; shoppingStaples: number; skincareProducts: number; exercises: number };
        };
        if (d.ok && d.secrets && d.counts) {
          setIntegDiag({ secrets: d.secrets, counts: d.counts });
        }
      }
      await loadTgStatus(tgLevelFilter, tgCategoryFilter);
    } catch {
      show('Erro ao carregar dados de segurança.', 'err');
    }
  }, [show, loadTgStatus, tgLevelFilter, tgCategoryFilter]);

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

        <Card>
          <div className={styles.cardBody}>
            <SectionHeader
              title="Inara Telegram Bot v3 (Diagnóstico ao vivo & Webhook)"
              action={
                <Button
                  size="sm"
                  variant="primary"
                  disabled={tgRegistering}
                  onClick={async () => {
                    setTgRegistering(true);
                    try {
                      const res = await fetch('/api/admin/inara/telegram/register-webhook', {
                        method: 'POST',
                      });
                      const d = (await res.json()) as {
                        ok?: boolean;
                        webhookUrl?: string;
                        error?: string;
                      };
                      if (res.ok && d.ok) {
                        show(`Webhook registrado: ${d.webhookUrl}`);
                        await loadTgStatus(tgLevelFilter, tgCategoryFilter);
                      } else {
                        show(d.error ?? 'Falha ao registrar webhook.', 'err');
                      }
                    } finally {
                      setTgRegistering(false);
                    }
                  }}
                >
                  {tgRegistering ? 'Registrando...' : 'Registrar Webhook no Telegram'}
                </Button>
              }
            />

            <div className={styles.diagGrid}>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>TELEGRAM_BOT_TOKEN</span>
                <span className={styles.diagValue}>
                  {tgStatus?.botTokenConfigured ? 'Configurada' : 'Ausente'}
                </span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>TELEGRAM_WEBHOOK_SECRET</span>
                <span className={styles.diagValue}>
                  {tgStatus?.webhookSecretConfigured ? 'Configurada' : 'Ausente'}
                </span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>Bot (getMe)</span>
                <span className={styles.diagValue}>
                  {tgStatus?.botUsername
                    ? `@${tgStatus.botUsername} (${tgStatus.botName || 'Inara'})`
                    : tgStatus?.telegramApiError
                      ? `Erro: ${tgStatus.telegramApiError}`
                      : '—'}
                </span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>Webhook URL</span>
                <span className={styles.diagValue}>
                  {tgStatus?.webhookUrl
                    ? `${tgStatus.webhookMatchesOrigin ? '✅ Bate com produção' : '⚠️ URL diferente'} · ${tgStatus.webhookUrl}`
                    : 'Não registrado'}
                </span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>Updates pendentes / IP</span>
                <span className={styles.diagValue}>
                  {tgStatus?.pendingUpdateCount ?? 0} pendente(s)
                  {tgStatus?.ipAddress ? ` · IP ${tgStatus.ipAddress}` : ''}
                </span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>Último erro do Telegram</span>
                <span className={styles.diagValue}>
                  {tgStatus?.lastErrorMessage
                    ? `${tgStatus.lastErrorMessage}${
                        tgStatus.lastErrorDate
                          ? ` (${new Date(tgStatus.lastErrorDate * 1000).toLocaleString('pt-BR')})`
                          : ''
                      }`
                    : 'Nenhum erro reportado'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
              <select
                value={tgTestUserId}
                onChange={(e) => setTgTestUserId(e.target.value)}
                aria-label="Morador para teste de envio"
              >
                <option value="">Primeiro morador vinculado</option>
                {(tgStatus?.linkedResidents ?? []).map((r) => (
                  <option key={r.userId} value={r.userId}>
                    {r.displayName} {r.telegramUsername ? `(${r.telegramUsername})` : ''}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="secondary"
                disabled={tgTestingSend || (tgStatus?.linkedResidents?.length ?? 0) === 0}
                onClick={async () => {
                  setTgTestingSend(true);
                  try {
                    const res = await fetch('/api/admin/inara/telegram/test-message', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ userId: tgTestUserId || undefined }),
                    });
                    const d = (await res.json()) as {
                      ok?: boolean;
                      sentTo?: string;
                      error?: string;
                    };
                    if (res.ok && d.ok) {
                      show(`Mensagem de teste enviada para ${d.sentTo}!`);
                      await loadTgStatus(tgLevelFilter, tgCategoryFilter);
                    } else {
                      show(d.error ?? 'Falha ao enviar mensagem de teste.', 'err');
                    }
                  } finally {
                    setTgTestingSend(false);
                  }
                }}
              >
                {tgTestingSend ? 'Enviando teste...' : 'Testar envio no Telegram'}
              </Button>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              <select
                value={tgLevelFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setTgLevelFilter(next);
                  void loadTgStatus(next, tgCategoryFilter);
                }}
              >
                <option value="">Todos os níveis</option>
                <option value="info">info</option>
                <option value="warning">warning</option>
                <option value="error">error</option>
                <option value="critical">critical</option>
              </select>
              <select
                value={tgCategoryFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setTgCategoryFilter(next);
                  void loadTgStatus(tgLevelFilter, next);
                }}
              >
                <option value="">Todas as categorias</option>
                <option value="auth">auth</option>
                <option value="ia">ia</option>
                <option value="parsing">parsing</option>
                <option value="telegram_api">telegram_api</option>
                <option value="db">db</option>
                <option value="routine">routine</option>
                <option value="media">media</option>
              </select>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void loadTgStatus(tgLevelFilter, tgCategoryFilter)}
              >
                Atualizar logs
              </Button>
            </div>

            {!tgStatus || tgStatus.logs.length === 0 ? (
              <p className={styles.muted} style={{ marginTop: 10 }}>
                Nenhum log do bot registrado com os filtros atuais.
              </p>
            ) : (
              <div className={styles.itemList} style={{ marginTop: 10 }}>
                {tgStatus.logs.map((log) => (
                  <div key={log.id} className={styles.itemRow}>
                    <div className={styles.itemInfo}>
                      <span className={styles.itemTitle}>
                        [{log.level.toUpperCase()}] ({log.category}) — {log.message}
                      </span>
                      <span className={styles.itemMeta}>{log.created_at}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        <SectionHeader title="Integrações & Chaves" />
        <Card>
          <div className={styles.sectionBody}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className={styles.muted}>Segredos configurados no Worker</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pingBusy}
                  onClick={() => {
                    setPingBusy(true);
                    void fetch('/api/admin/integrations/ping', { method: 'POST' })
                      .then((r) => r.json())
                      .then((j: { ok?: boolean; pings?: typeof pingResults }) => {
                        if (j.ok && j.pings) {
                          setPingResults(j.pings);
                          show('Conectividade das APIs externas verificada.');
                        }
                      })
                      .catch(() => show('Erro ao testar conectividade.', 'err'))
                      .finally(() => setPingBusy(false));
                  }}
                >
                  {pingBusy ? 'Testando...' : 'Testar conectividade'}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={seedBusy}
                  onClick={() => {
                    setSeedBusy(true);
                    void fetch('/api/admin/catalogs/seed', { method: 'POST' })
                      .then((r) => r.json())
                      .then((j: { ok?: boolean; counts?: { foods: number; shoppingStaples: number; skincareProducts: number; exercises: number } }) => {
                        if (j.ok && j.counts) {
                          setIntegDiag((prev) =>
                            prev ? { ...prev, counts: j.counts! } : { secrets: {}, counts: j.counts! }
                          );
                          show('Catálogos base sincronizados no D1.');
                        }
                      })
                      .catch(() => show('Erro ao popular catálogos.', 'err'))
                      .finally(() => setSeedBusy(false));
                  }}
                >
                  {seedBusy ? 'Sincronizando...' : 'Popular / Atualizar catálogos base'}
                </Button>
              </div>
            </div>

            <div className={styles.diagGrid}>
              {(
                [
                  'GEMINI_API_KEY',
                  'TELEGRAM_BOT_TOKEN',
                  'TELEGRAM_WEBHOOK_SECRET',
                  'AUTH_SESSION_SECRET',
                ] as const
              ).map((keyName) => (
                <div key={keyName} className={styles.diagBox}>
                  <span className={styles.diagLabel}>{keyName}</span>
                  <span className={styles.diagValue}>
                    {integDiag?.secrets?.[keyName] ? 'Configurada' : 'Ausente'}
                  </span>
                </div>
              ))}
            </div>

            <span className={styles.muted} style={{ marginTop: 8 }}>
              APIs gratuitas (Zero Chave)
            </span>
            <div className={styles.diagGrid}>
              {(
                [
                  ['open_meteo', 'Open-Meteo (Clima)'],
                  ['open_food_facts', 'Open Food Facts (Nutrição)'],
                  ['open_beauty_facts', 'Open Beauty Facts (Cosméticos)'],
                  ['open_library', 'Open Library (Livros)'],
                ] as const
              ).map(([key, label]) => {
                const ping = pingResults[key];
                return (
                  <div key={key} className={styles.diagBox}>
                    <span className={styles.diagLabel}>{label}</span>
                    <span className={styles.diagValue}>
                      {ping
                        ? ping.ok
                          ? `Online (${ping.latencyMs}ms)`
                          : `Falha (${ping.status ?? 'timeout'})`
                        : 'Sem chave · Pronto'}
                    </span>
                  </div>
                );
              })}
            </div>

            <span className={styles.muted} style={{ marginTop: 8 }}>
              Catálogos no D1
            </span>
            <div className={styles.diagGrid}>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>catalog_foods (TACO + OFF)</span>
                <span className={styles.diagValue}>{integDiag?.counts.foods ?? 0} itens</span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>catalog_shopping_staples</span>
                <span className={styles.diagValue}>
                  {integDiag?.counts.shoppingStaples ?? 0} itens
                </span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>catalog_skincare_products</span>
                <span className={styles.diagValue}>
                  {integDiag?.counts.skincareProducts ?? 0} itens
                </span>
              </div>
              <div className={styles.diagBox}>
                <span className={styles.diagLabel}>catalog_exercises</span>
                <span className={styles.diagValue}>{integDiag?.counts.exercises ?? 0} itens</span>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
