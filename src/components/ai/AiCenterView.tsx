'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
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

type AiTab = 'suggestions' | 'schedule' | 'memory';

interface AiSuggestion {
  id: string;
  suggestionType: string;
  title: string;
  description: string;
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

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const ACTION_LABELS: Record<AiJob['actionType'], string> = {
  nightly_digest: 'Resumo noturno',
  weekly_review: 'Revisão semanal',
  auto_achievements_check: 'Checar conquistas',
  email_digest: 'Resumo por e-mail',
};

export function AiCenterView() {
  const { authUser, authLoaded, setPendingAiCount } = useSession();
  const [tab, setTab] = useState<AiTab>('suggestions');
  const [aiServerEnabled, setAiServerEnabled] = useState(false);

  const [suggestions, setSuggestions] = useState<AiSuggestion[]>([]);
  const [jobs, setJobs] = useState<AiJob[]>([]);
  const [docs, setDocs] = useState<AiMemoryDoc[]>([]);
  const [feedback, setFeedback] = useState('');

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
    window.setTimeout(() => setFeedback(''), 3000);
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
        const d = (await sugRes.json()) as { suggestions?: AiSuggestion[] };
        const list = d.suggestions ?? [];
        setSuggestions(list);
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
      // Keep UI usable if offline.
    }
  }, [selectedSector, setPendingAiCount]);

  useEffect(() => {
    if (authUser?.aiEnabled) {
      void loadData();
    }
  }, [authUser?.aiEnabled, loadData]);

  function selectDoc(doc: AiMemoryDoc) {
    setSelectedSector(doc.sectorKey);
    setEditTone(doc.toneOverride);
    setEditMd(doc.contentMd);
  }

  async function resolveSuggestion(
    id: string,
    status: 'accepted' | 'adjusted' | 'rejected',
    extra?: { title?: string; description?: string }
  ) {
    const res = await fetch(`/api/ai/suggestions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, ...extra }),
    });
    if (res.ok) {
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
      showNotice(
        status === 'accepted'
          ? 'Sugestão aceita.'
          : status === 'adjusted'
          ? 'Sugestão ajustada e salva.'
          : 'Sugestão recusada.'
      );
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
      showNotice('Agendamento salvo no D1.');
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
      showNotice('Memória (.md) salva no D1.');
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
        subtitle={aiServerEnabled ? 'Ativa no servidor' : 'Estrutura pronta · IA dormente'}
        backHref="/"
        hideAiShortcut
      />

      <div className={styles.page}>
        {!aiServerEnabled ? (
          <p className={styles.dormantBanner}>
            AI_FEATURES_ENABLED está em &quot;false&quot;. Nenhuma chamada real ao Gemini é feita
            neste sprint. Sugestões, agenda e memória já salvam no D1.
          </p>
        ) : null}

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
            <Button
              variant="secondary"
              fullWidth
              disabled={!aiServerEnabled}
              title="Bloqueado enquanto AI_FEATURES_ENABLED=false"
            >
              {aiServerEnabled
                ? 'Gerar novas conquistas'
                : 'Gerar novas conquistas (bloqueado · IA dormente)'}
            </Button>

            {suggestions.length === 0 ? (
              <EmptyState
                title="Sem sugestões no momento"
                description="Quando a geração automática for ativada em sprint futuro, elas aparecerão aqui."
              />
            ) : (
              <div className={styles.cardsGrid}>
                {suggestions.map((s) => (
                  <Card key={s.id} className={styles.itemCard}>
                    <div className={styles.itemTop}>
                      <div>
                        <h2 className={styles.itemTitle}>{s.title}</h2>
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
                          ? 'Aceita'
                          : s.status === 'adjusted'
                          ? 'Ajustada'
                          : 'Recusada'}
                      </span>
                    </div>

                    {s.status === 'pending' ? (
                      <div className={styles.btnRow3}>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => void resolveSuggestion(s.id, 'accepted')}
                        >
                          Aceitar
                        </Button>
                        <Button
                          size="sm"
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
                          onClick={() => void resolveSuggestion(s.id, 'rejected')}
                        >
                          Recusar
                        </Button>
                      </div>
                    ) : null}
                  </Card>
                ))}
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
                description="Configure horários para os disparos do Heartbeat Cron."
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
            description="Avaliado pelo Heartbeat Cron quando IA estiver ativa."
          />
          <Button type="submit" variant="primary" fullWidth>
            Salvar agendamento
          </Button>
        </form>
      </Sheet>
    </>
  );
}
