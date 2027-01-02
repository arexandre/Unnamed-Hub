'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import styles from './AiCenterView.module.scss';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';

type AiTab = 'suggestions' | 'schedule' | 'memory';

interface AiSuggestion {
  id: string;
  suggestionType: string;
  title: string;
  description: string;
  payloadJson?: string;
  status: 'pending' | 'accepted' | 'adjusted' | 'rejected';
  createdAt: string;
}

interface AiJob {
  id: string;
  name: string;
  actionType: 'nightly_digest' | 'weekly_review' | 'auto_achievements_check' | 'email_digest';
  scheduleHhmm: string;
  daysOfWeek: number[];
  enabled: boolean;
  triggerOnAllCompleted: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
}

interface AiMemoryDoc {
  sectorKey: string;
  title: string;
  toneOverride: string;
  contentMd: string;
  version: number;
  updatedAt: string;
}

interface BriefingState {
  featureKey: string;
  headline: string;
  summary: string;
  model: string;
  latencyMs: number;
  blockedByAvailability: number;
  availabilityLabel: string;
}

interface AdminAiPayload {
  ok: true;
  policies: {
    ai_master_enabled: boolean;
    ai_daily_limit_per_user: number;
    ai_heartbeat_enabled: boolean;
  };
  envStatus: {
    aiFeaturesEnabled: boolean;
    geminiKeyConfigured: boolean;
    defaultModel: string;
    liteModel: string;
  };
  metricsToday: {
    totalCalls: number;
    okCalls: number;
    errorCalls: number;
    quotaBlocked: number;
    promptTokens: number;
    outputTokens: number;
    avgLatencyMs: number;
  };
  perUserToday: Array<{
    userId: string;
    username: string;
    callsToday: number;
    tokensToday: number;
  }>;
  recentLogs: Array<{
    id: string;
    username: string;
    featureKey: string;
    modelName: string;
    status: 'ok' | 'error' | 'quota_blocked';
    promptTokens: number;
    outputTokens: number;
    latencyMs: number;
    errorMessage: string;
    createdAt: string;
  }>;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const ACTION_LABELS: Record<AiJob['actionType'], string> = {
  nightly_digest: 'Resumo noturno',
  weekly_review: 'Revisão semanal',
  auto_achievements_check: 'Checar conquistas',
  email_digest: 'Resumo por e-mail',
};

function parsePayloadMeta(raw?: string): {
  moduleKey?: string;
  actionKind?: string;
} {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as { moduleKey?: string; actionKind?: string };
    }
  } catch {
    return {};
  }
  return {};
}

function AdminAiMonitorPanel() {
  const [data, setData] = useState<AdminAiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningCron, setRunningCron] = useState(false);
  const [limitInput, setLimitInput] = useState('12');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadAdminAi = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/ai', { cache: 'no-store' });
      const json = (await res.json()) as AdminAiPayload & { error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error ?? 'Não foi possível carregar o monitoramento de IA.');
        return;
      }
      setData(json);
      setLimitInput(String(json.policies.ai_daily_limit_per_user));
    } catch {
      setErrorMsg('Sem conexão ao carregar monitoramento de IA.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminAi();
  }, [loadAdminAi]);

  async function patchPolicy(partial: Partial<AdminAiPayload['policies']>) {
    if (!data || saving) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/policies', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data.policies, ...partial }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error ?? 'Erro ao salvar política de IA.');
        return;
      }
      setNotice('Configuração global de IA atualizada.');
      window.setTimeout(() => setNotice(''), 3000);
      await loadAdminAi();
    } catch {
      setErrorMsg('Sem conexão ao atualizar política de IA.');
    } finally {
      setSaving(false);
    }
  }

  async function triggerHeartbeat() {
    setRunningCron(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/cron/heartbeat', { method: 'POST' });
      const json = (await res.json()) as {
        ok: boolean;
        checkedJobs?: number;
        executedJobs?: number;
      };
      if (res.ok && json.ok) {
        setNotice(
          `Heartbeat executado: ${json.executedJobs ?? 0}/${json.checkedJobs ?? 0} job(s) processado(s).`
        );
        window.setTimeout(() => setNotice(''), 4000);
        await loadAdminAi();
      } else {
        setErrorMsg('Falha ao disparar o Heartbeat.');
      }
    } catch {
      setErrorMsg('Sem conexão ao disparar o Heartbeat.');
    } finally {
      setRunningCron(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Sistema & Monitoramento IA"
        subtitle="Kill-switch global, cotas e auditoria"
        backHref="/ajustes/admin"
        hideAiShortcut
        right={
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => void loadAdminAi()}
            aria-label="Atualizar dados"
          >
            <RefreshCw size={17} strokeWidth={1.75} />
          </button>
        }
      />

      <div className={styles.page}>
        {notice ? <p className={styles.feedback}>{notice}</p> : null}
        {errorMsg ? <p className={styles.errorBanner}>{errorMsg}</p> : null}

        {loading && !data ? (
          <HubLoadingScreen variant="panel" label="Carregando métricas..." onRetry={() => void loadAdminAi()} />
        ) : data ? (
          <>
            <div className={styles.kpiGrid}>
              <div className={styles.kpiBox}>
                <span className={styles.kpiLabel}>GEMINI_API_KEY</span>
                <span className={styles.kpiValue}>
                  {data.envStatus.geminiKeyConfigured ? 'Configurada' : 'Ausente'}
                </span>
              </div>
              <div className={styles.kpiBox}>
                <span className={styles.kpiLabel}>Chamadas hoje</span>
                <span className={styles.kpiValue}>
                  {data.metricsToday.okCalls}
                  {data.metricsToday.quotaBlocked > 0
                    ? ` (${data.metricsToday.quotaBlocked} bloq.)`
                    : ''}
                </span>
              </div>
              <div className={styles.kpiBox}>
                <span className={styles.kpiLabel}>Tokens hoje</span>
                <span className={styles.kpiValue}>
                  {data.metricsToday.promptTokens + data.metricsToday.outputTokens}
                </span>
              </div>
              <div className={styles.kpiBox}>
                <span className={styles.kpiLabel}>Latência média</span>
                <span className={styles.kpiValue}>
                  {data.metricsToday.avgLatencyMs > 0
                    ? `${data.metricsToday.avgLatencyMs} ms`
                    : '—'}
                </span>
              </div>
            </div>

            <Card>
              <div className={styles.cardStack}>
                <SectionHeader title="Controle global" />
                <div className={styles.btnRow2}>
                  <Button
                    variant={data.policies.ai_master_enabled ? 'danger' : 'primary'}
                    disabled={saving}
                    onClick={() =>
                      void patchPolicy({
                        ai_master_enabled: !data.policies.ai_master_enabled,
                      })
                    }
                  >
                    {data.policies.ai_master_enabled ? 'Pausar IA globalmente' : 'Ligar IA globalmente'}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={runningCron}
                    onClick={() => void triggerHeartbeat()}
                  >
                    {runningCron ? 'Executando...' : 'Executar Heartbeat'}
                  </Button>
                </div>

                <Toggle
                  checked={data.policies.ai_heartbeat_enabled}
                  disabled={saving}
                  onChange={(checked) => void patchPolicy({ ai_heartbeat_enabled: checked })}
                  label="Heartbeat automático ativo"
                  description={`Modelos: ${data.envStatus.defaultModel} / ${data.envStatus.liteModel}`}
                />

                <div className={styles.quotaEditRow}>
                  <Input
                    id="admin-ai-limit"
                    type="number"
                    min={1}
                    max={200}
                    label="Cota diária padrão por usuário"
                    value={limitInput}
                    onChange={(e) => setLimitInput(e.target.value)}
                  />
                  <Button
                    variant="secondary"
                    disabled={saving}
                    onClick={() =>
                      void patchPolicy({
                        ai_daily_limit_per_user: Math.max(1, Math.min(200, Number(limitInput) || 12)),
                      })
                    }
                  >
                    Salvar cota
                  </Button>
                </div>
              </div>
            </Card>

            <SectionHeader title="Uso recente (ai_usage_logs)" />
            {data.recentLogs.length === 0 ? (
              <EmptyState
                title="Sem chamadas registradas"
                description="As próximas gerações dos usuários aparecerão aqui com tokens e latência."
              />
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.logTable}>
                  <thead>
                    <tr>
                      <th>Usuário</th>
                      <th>Ação</th>
                      <th>Modelo</th>
                      <th>Status</th>
                      <th>Tokens</th>
                      <th>Latência</th>
                      <th>Erro</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentLogs.map((row) => (
                      <tr key={row.id}>
                        <td>{row.username}</td>
                        <td>{row.featureKey}</td>
                        <td className={styles.monoCell}>{row.modelName}</td>
                        <td>
                          <span
                            className={`${styles.badge} ${
                              row.status === 'ok'
                                ? styles.badgeOk
                                : row.status === 'error'
                                ? styles.badgeAlert
                                : ''
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className={styles.monoCell}>
                          {row.promptTokens + row.outputTokens}
                        </td>
                        <td className={styles.monoCell}>{row.latencyMs}ms</td>
                        <td className={styles.errCell}>{row.errorMessage || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : null}
      </div>
    </>
  );
}

export function AiCenterView() {
  const { authUser, authLoaded, setPendingAiCount, notifyDataChanged } = useSession();

  const [tab, setTab] = useState<AiTab>('suggestions');
  const [aiServerEnabled, setAiServerEnabled] = useState(false);
  const [quota, setQuota] = useState<{ usedToday: number; effectiveLimit: number; remaining: number }>({
    usedToday: 0,
    effectiveLimit: 12,
    remaining: 12,
  });

  const [suggestions, setSuggestions] = useState<AiSuggestion[]>([]);
  const [jobs, setJobs] = useState<AiJob[]>([]);
  const [docs, setDocs] = useState<AiMemoryDoc[]>([]);
  const [briefing, setBriefing] = useState<BriefingState | null>(null);
  const [generating, setGenerating] = useState<'daily_briefing' | 'weekly_review' | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Adjust suggestion sheet
  const [adjusting, setAdjusting] = useState<AiSuggestion | null>(null);
  const [adjustTitle, setAdjustTitle] = useState('');
  const [adjustDesc, setAdjustDesc] = useState('');

  // Job creation sheet
  const [jobSheetOpen, setJobSheetOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [jobName, setJobName] = useState('');
  const [jobAction, setJobAction] = useState<AiJob['actionType']>('nightly_digest');
  const [jobTime, setJobTime] = useState('22:30');
  const [jobDays, setJobDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [jobTriggerAll, setJobTriggerAll] = useState(false);

  // Memory editor
  const [selectedSector, setSelectedSector] = useState<string>('core_perfil');
  const [editTone, setEditTone] = useState('');
  const [editMd, setEditMd] = useState('');

  const showNotice = useCallback((msg: string) => {
    setFeedback(msg);
    setErrorMsg('');
    window.setTimeout(() => setFeedback(''), 3500);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [statusRes, sugRes, jobRes, memRes] = await Promise.all([
        fetch('/api/system/status', { cache: 'no-store' }),
        fetch('/api/ai/suggestions', { cache: 'no-store' }),
        fetch('/api/ai/jobs', { cache: 'no-store' }),
        fetch('/api/ai/memory', { cache: 'no-store' }),
      ]);
      if (statusRes.ok) {
        const s = (await statusRes.json()) as { aiEnabled?: boolean };
        setAiServerEnabled(s.aiEnabled === true);
      }
      if (sugRes.ok) {
        const d = (await sugRes.json()) as {
          suggestions?: AiSuggestion[];
          quota?: { usedToday: number; effectiveLimit: number; remaining: number };
          aiReady?: boolean;
        };
        const list = d.suggestions ?? [];
        setSuggestions(list);
        if (d.quota) setQuota(d.quota);
        if (typeof d.aiReady === 'boolean') setAiServerEnabled(d.aiReady);
        setPendingAiCount(list.filter((item) => item.status === 'pending').length);
      }
      if (jobRes.ok) {
        const d = (await jobRes.json()) as { jobs?: AiJob[] };
        setJobs(d.jobs ?? []);
      }
      if (memRes.ok) {
        const d = (await memRes.json()) as { docs?: AiMemoryDoc[] };
        const list = d.docs ?? [];
        setDocs(list);
        const found = list.find((doc) => doc.sectorKey === selectedSector) ?? list[0];
        if (found) {
          setSelectedSector(found.sectorKey);
          setEditTone(found.toneOverride);
          setEditMd(found.contentMd);
        }
      }
    } catch {
      setErrorMsg('Sem conexão ao carregar a Central da IA.');
    }
  }, [selectedSector, setPendingAiCount]);

  useEffect(() => {
    if (authLoaded && authUser?.role === 'full_user' && authUser.aiEnabled) {
      void loadData();
    }
  }, [authLoaded, authUser?.role, authUser?.aiEnabled, loadData]);

  if (authLoaded && authUser?.role === 'admin') {
    return <AdminAiMonitorPanel />;
  }

  function selectDoc(doc: AiMemoryDoc) {
    setSelectedSector(doc.sectorKey);
    setEditTone(doc.toneOverride);
    setEditMd(doc.contentMd);
  }

  async function handleGenerate(featureKey: 'daily_briefing' | 'weekly_review') {
    if (generating) return;
    setGenerating(featureKey);
    setErrorMsg('');
    try {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ featureKey }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        briefing?: BriefingState;
        suggestions?: AiSuggestion[];
        quota?: { usedToday: number; effectiveLimit: number; remaining: number };
      };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error ?? 'Não foi possível gerar agora. Tente novamente.');
        return;
      }
      if (json.briefing) setBriefing(json.briefing);
      if (json.quota) setQuota(json.quota);
      if (json.suggestions && json.suggestions.length > 0) {
        setSuggestions((prev) => {
          const next = [...json.suggestions!, ...prev];
          setPendingAiCount(next.filter((item) => item.status === 'pending').length);
          return next;
        });
      }
      showNotice(
        featureKey === 'daily_briefing'
          ? 'Briefing do dia gerado.'
          : 'Análise semanal gerada.'
      );
    } catch {
      setErrorMsg('Sem conexão ao consultar o assistente.');
    } finally {
      setGenerating(null);
    }
  }

  async function resolveSuggestion(
    id: string,
    status: 'accepted' | 'adjusted' | 'rejected',
    extra?: { title?: string; description?: string; applyAction?: boolean }
  ) {
    if (busyId) return;
    setBusyId(id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/ai/suggestions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, ...extra }),
      });
      const json = (await res.json()) as { ok: boolean; appliedAction?: string | null; error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error ?? 'Não foi possível atualizar a sugestão.');
        return;
      }
      setSuggestions((prev) => {
        const next = prev.map((s) =>
          s.id === id
            ? {
                ...s,
                status,
                title: extra?.title ?? s.title,
                description: extra?.description ?? s.description,
              }
            : s
        );
        setPendingAiCount(next.filter((item) => item.status === 'pending').length);
        return next;
      });
      if (json.appliedAction) {
        notifyDataChanged();
        showNotice(json.appliedAction);
      } else {
        showNotice(
          status === 'accepted'
            ? 'Sugestão aplicada.'
            : status === 'adjusted'
            ? 'Sugestão ajustada e salva.'
            : 'Sugestão dispensada.'
        );
      }
    } catch {
      setErrorMsg('Sem conexão ao atualizar a sugestão.');
    } finally {
      setBusyId(null);
    }
  }

  function openNewJob() {
    setEditingJobId(null);
    setJobName('');
    setJobAction('nightly_digest');
    setJobTime('22:30');
    setJobDays([0, 1, 2, 3, 4, 5, 6]);
    setJobTriggerAll(false);
    setJobSheetOpen(true);
  }

  function openEditJob(job: AiJob) {
    setEditingJobId(job.id);
    setJobName(job.name);
    setJobAction(job.actionType);
    setJobTime(job.scheduleHhmm);
    setJobDays(job.daysOfWeek);
    setJobTriggerAll(job.triggerOnAllCompleted);
    setJobSheetOpen(true);
  }

  async function handleSaveJob(e: React.FormEvent) {
    e.preventDefault();
    if (!jobName.trim()) return;
    const url = editingJobId ? `/api/ai/jobs/${encodeURIComponent(editingJobId)}` : '/api/ai/jobs';
    const method = editingJobId ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: jobName,
        actionType: jobAction,
        scheduleHhmm: jobTime,
        daysOfWeek: jobDays,
        triggerOnAllCompleted: jobTriggerAll,
      }),
    });
    if (res.ok) {
      setJobSheetOpen(false);
      await loadData();
      showNotice('Agendamento salvo.');
    }
  }

  async function toggleJobEnabled(job: AiJob) {
    const res = await fetch(`/api/ai/jobs/${encodeURIComponent(job.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !job.enabled }),
    });
    if (res.ok) {
      setJobs((prev) =>
        prev.map((j) => (j.id === job.id ? { ...j, enabled: !job.enabled } : j))
      );
    }
  }

  async function deleteJob(id: string) {
    const res = await fetch(`/api/ai/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      setJobs((prev) => prev.filter((j) => j.id !== id));
      showNotice('Agendamento removido.');
    }
  }

  async function handleSaveMemory(e: React.FormEvent) {
    e.preventDefault();
    const doc = docs.find((d) => d.sectorKey === selectedSector);
    const res = await fetch(`/api/ai/memory/${encodeURIComponent(selectedSector)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: doc?.title ?? selectedSector,
        toneOverride: editTone,
        contentMd: editMd,
      }),
    });
    if (res.ok) {
      await loadData();
      showNotice('Memória (.md) salva.');
    }
  }

  if (authLoaded && !authUser?.aiEnabled) {
    return (
      <>
        <PageHeader title="Central da IA" backHref="/" hideAiShortcut />
        <div className={styles.page}>
          <EmptyState
            title="IA não habilitada para este usuário"
            description="O administrador pode habilitar o acesso por usuário em Ajustes > Admin."
            action={
              <Link href="/">
                <Button variant="primary">Voltar para Home</Button>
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
        title="Central da IA"
        subtitle={
          aiServerEnabled
            ? `Ativa · ${quota.usedToday}/${quota.effectiveLimit} hoje`
            : 'Assistente em pausa'
        }
        backHref="/"
        hideAiShortcut
      />

      <div className={styles.page}>
        {!aiServerEnabled ? (
          <p className={styles.dormantBanner}>
            O assistente está em pausa no momento. Você continua podendo editar sua memória pessoal
            e organizar seus horários normalmente.
          </p>
        ) : null}

        {errorMsg ? <p className={styles.errorBanner}>{errorMsg}</p> : null}

        <div className={styles.tabs} role="tablist" aria-label="Abas da Central da IA">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'suggestions'}
            className={`${styles.tabBtn} ${tab === 'suggestions' ? styles.tabActive : ''}`}
            onClick={() => setTab('suggestions')}
          >
            Sugestões
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'schedule'}
            className={`${styles.tabBtn} ${tab === 'schedule' ? styles.tabActive : ''}`}
            onClick={() => setTab('schedule')}
          >
            Agenda
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'memory'}
            className={`${styles.tabBtn} ${tab === 'memory' ? styles.tabActive : ''}`}
            onClick={() => setTab('memory')}
          >
            Memória (.md)
          </button>
        </div>

        {feedback ? <p className={styles.feedback}>{feedback}</p> : null}

        {tab === 'suggestions' ? (
          <div className={styles.cardStack}>
            <div className={styles.btnRow2}>
              <Button
                variant="primary"
                disabled={!aiServerEnabled || generating !== null || quota.remaining === 0}
                onClick={() => void handleGenerate('daily_briefing')}
              >
                <Sparkles size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {generating === 'daily_briefing'
                    ? 'Gerando...'
                    : 'Gerar briefing do dia'}
                </span>
              </Button>
              <Button
                variant="secondary"
                disabled={!aiServerEnabled || generating !== null || quota.remaining === 0}
                onClick={() => void handleGenerate('weekly_review')}
              >
                {generating === 'weekly_review'
                  ? 'Analisando...'
                  : 'Analisar minha semana'}
              </Button>
            </div>
            <p className={styles.quotaNote}>
              Uso hoje: {quota.usedToday} de {quota.effectiveLimit} gerações disponíveis.
            </p>

            {briefing ? (
              <Card>
                <div className={styles.cardStack}>
                  <div className={styles.itemTop}>
                    <h2 className={styles.itemTitle}>{briefing.headline}</h2>
                    <span className={`${styles.badge} ${styles.badgeOk}`}>
                      {briefing.availabilityLabel}
                    </span>
                  </div>
                  <p className={styles.briefingText}>{briefing.summary}</p>
                  {briefing.blockedByAvailability > 0 ? (
                    <p className={styles.itemMeta}>
                      {briefing.blockedByAvailability} sugestão(ões) filtrada(s) para respeitar
                      seu horário atual de sono, trabalho ou viagem.
                    </p>
                  ) : null}
                </div>
              </Card>
            ) : null}

            {suggestions.length === 0 ? (
              <EmptyState
                title="Sem sugestões no momento"
                description="Gere um briefing do dia ou uma análise da semana para receber ações contextualizadas."
              />
            ) : (
              <div className={styles.cardsGrid}>
                {suggestions.map((s) => {
                  const meta = parsePayloadMeta(s.payloadJson);
                  return (
                    <Card key={s.id} className={styles.itemCard}>
                      <div className={styles.itemTop}>
                        <div>
                          <div className={styles.titleLine}>
                            <h2 className={styles.itemTitle}>{s.title}</h2>
                            {meta.moduleKey && meta.moduleKey !== 'geral' ? (
                              <span className={styles.moduleTag}>{meta.moduleKey}</span>
                            ) : null}
                          </div>
                          <p className={styles.itemMeta}>{s.description}</p>
                        </div>
                        <span
                          className={`${styles.badge} ${
                            s.status === 'accepted' || s.status === 'adjusted'
                              ? styles.badgeOk
                              : s.status === 'rejected'
                              ? styles.badgeAlert
                              : ''
                          }`}
                        >
                          {s.status === 'pending'
                            ? 'Pendente'
                            : s.status === 'accepted'
                            ? 'Aplicada'
                            : s.status === 'adjusted'
                            ? 'Ajustada'
                            : 'Dispensada'}
                        </span>
                      </div>

                      {s.status === 'pending' ? (
                        <div className={styles.btnRow3}>
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={busyId === s.id}
                            onClick={() =>
                              void resolveSuggestion(s.id, 'accepted', { applyAction: true })
                            }
                          >
                            Aplicar
                          </Button>
                          <Button
                            size="sm"
                            disabled={busyId === s.id}
                            onClick={() => {
                              setAdjusting(s);
                              setAdjustTitle(s.title);
                              setAdjustDesc(s.description);
                            }}
                          >
                            Ajustar
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busyId === s.id}
                            onClick={() => void resolveSuggestion(s.id, 'rejected')}
                          >
                            Dispensar
                          </Button>
                        </div>
                      ) : null}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'schedule' ? (
          <div className={styles.cardStack}>
            <Button variant="primary" fullWidth onClick={openNewJob}>
              Novo agendamento
            </Button>

            {jobs.length === 0 ? (
              <EmptyState
                title="Nenhum agendamento"
                description="Configure horários para os disparos automáticos respeitando sua disponibilidade."
              />
            ) : (
              <div className={styles.cardsGrid}>
                {jobs.map((job) => (
                  <Card key={job.id} className={styles.itemCard}>
                    <Toggle
                      checked={job.enabled}
                      onChange={() => void toggleJobEnabled(job)}
                      label={job.name}
                      description={`${ACTION_LABELS[job.actionType]} · ${job.scheduleHhmm} · ${job.daysOfWeek
                        .map((d) => WEEKDAYS[d])
                        .join(', ')}`}
                    />
                    <p className={styles.itemMeta}>
                      Concluir atuais dispara novas conquistas:{' '}
                      {job.triggerOnAllCompleted ? 'Sim' : 'Não'}
                    </p>
                    <div className={styles.btnRow2}>
                      <Button size="sm" onClick={() => openEditJob(job)}>
                        Editar
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => void deleteJob(job.id)}>
                        <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                        <span>Excluir</span>
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'memory' ? (
          <div className={styles.memoryLayout}>
            <div className={styles.memorySidebar}>
              <SectionHeader title="Setores (.md)" />
              <div className={styles.listBox}>
                {docs.map((doc) => (
                  <button
                    key={doc.sectorKey}
                    type="button"
                    className={`${styles.sectorRow} ${
                      doc.sectorKey === selectedSector ? styles.sectorActive : ''
                    }`}
                    onClick={() => selectDoc(doc)}
                  >
                    <span className={styles.sectorCopy}>
                      <span className={styles.itemTitle}>{doc.title}</span>
                      <span className={styles.itemMeta}>
                        {doc.sectorKey}.md · v{doc.version}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.memoryEditor}>
              <Card>
                <form onSubmit={handleSaveMemory} className={styles.form}>
                  <Input
                    id="ai-tone"
                    label="Tom individual deste setor"
                    placeholder="Ex.: Direto, prático e objetivo"
                    value={editTone}
                    onChange={(e) => setEditTone(e.target.value)}
                  />
                  <Textarea
                    id="ai-content-md"
                    label={`Conteúdo (${selectedSector}.md)`}
                    className={styles.monoArea}
                    value={editMd}
                    onChange={(e) => setEditMd(e.target.value)}
                  />
                  <Button type="submit" variant="primary" fullWidth>
                    Salvar memória (.md)
                  </Button>
                </form>
              </Card>
            </div>
          </div>
        ) : null}
      </div>

      <Sheet
        open={Boolean(adjusting)}
        onClose={() => setAdjusting(null)}
        title="Ajustar sugestão"
      >
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            if (!adjusting) return;
            void resolveSuggestion(adjusting.id, 'adjusted', {
              title: adjustTitle,
              description: adjustDesc,
            });
            setAdjusting(null);
          }}
        >
          <Input
            id="adj-title"
            label="Título"
            value={adjustTitle}
            onChange={(e) => setAdjustTitle(e.target.value)}
            required
          />
          <Textarea
            id="adj-desc"
            label="Descrição"
            value={adjustDesc}
            onChange={(e) => setAdjustDesc(e.target.value)}
          />
          <Button type="submit" variant="primary" fullWidth>
            Salvar ajuste
          </Button>
        </form>
      </Sheet>

      <Sheet
        open={jobSheetOpen}
        onClose={() => setJobSheetOpen(false)}
        title={editingJobId ? 'Editar agendamento' : 'Novo agendamento'}
      >
        <form className={styles.form} onSubmit={handleSaveJob}>
          <Input
            id="job-name"
            label="Nome"
            placeholder="Ex.: Resumo noturno"
            value={jobName}
            onChange={(e) => setJobName(e.target.value)}
            required
          />
          <Select
            id="job-action"
            label="Ação"
            value={jobAction}
            onChange={(e) => setJobAction(e.target.value as AiJob['actionType'])}
          >
            <option value="nightly_digest">Resumo noturno</option>
            <option value="weekly_review">Revisão semanal</option>
            <option value="auto_achievements_check">Checagem de conquistas</option>
            <option value="email_digest">Resumo por e-mail</option>
          </Select>
          <Input
            id="job-time"
            type="time"
            label="Horário (America/Sao_Paulo)"
            value={jobTime}
            onChange={(e) => setJobTime(e.target.value)}
            required
          />
          <div>
            <span className={styles.fieldLabel}>Dias da semana</span>
            <div className={styles.daysRow}>
              {WEEKDAYS.map((day, idx) => {
                const active = jobDays.includes(idx);
                return (
                  <button
                    key={day}
                    type="button"
                    className={`${styles.dayBtn} ${active ? styles.dayBtnActive : ''}`}
                    onClick={() =>
                      setJobDays((prev) =>
                        prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort()
                      )
                    }
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
          <Toggle
            checked={jobTriggerAll}
            onChange={setJobTriggerAll}
            label="Gerar novas conquistas ao concluir atuais"
            description="Respeita automaticamente janelas de sono, trabalho e viagem."
          />
          <Button type="submit" variant="primary" fullWidth>
            Salvar agendamento
          </Button>
        </form>
      </Sheet>
    </>
  );
}
