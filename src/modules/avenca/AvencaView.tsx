'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  ALL_WEEKDAYS,
  AVENCA_BOTTLE_STYLES,
  AVENCA_BOTTLE_TONES,
  AVENCA_CATEGORIES,
  AVENCA_WEEKDAYS,
  buildAvencaAdherenceGrid,
  detectAvencaShift,
  filterAvencaStepsForShiftAndDay,
  formatDaysOfWeekShort,
  getAvencaCategoryLabel,
  getProductExpiryStatus,
  type AvencaBottleStyle,
  type AvencaBottleTone,
  type AvencaProductCategory,
  type AvencaProductStatus,
  type AvencaShift,
} from '@/core/sprint4/avenca';
import type {
  AvencaOverviewResponse,
  D1AvencaLog,
  D1AvencaProduct,
  D1AvencaStep,
} from '@/core/sprint4/types';
import { formatShortDate } from '@/core/time';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { ProductBottle } from '@/components/ui/ProductBottle';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Sheet } from '@/components/ui/Sheet';
import styles from './Avenca.module.scss';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';

type AvencaTab = 'hoje' | 'bancada' | 'turnos' | 'historico';

export function AvencaView() {
  const { dataVersion, notifyDataChanged, refreshProgress, showUndoToast } = useSession();

  const [tab, setTab] = useState<AvencaTab>('hoje');
  const [shift, setShift] = useState<AvencaShift>(() => detectAvencaShift(new Date()));
  const [data, setData] = useState<AvencaOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'alert'>('ok');

  // Hoje checkoffs
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [savingLog, setSavingLog] = useState(false);

  // Assisted routine modal
  const [guidedOpen, setGuidedOpen] = useState(false);
  const [guidedIdx, setGuidedIdx] = useState(0);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  // Bancada filters & product modal
  const [prodStatusFilter, setProdStatusFilter] = useState<AvencaProductStatus>('active');
  const [prodCatFilter, setProdCatFilter] = useState<'all' | AvencaProductCategory>('all');
  const [prodSheetOpen, setProdSheetOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pCategory, setPCategory] = useState<AvencaProductCategory>('serum');
  const [pStyle, setPStyle] = useState<AvencaBottleStyle>('dropper');
  const [pTone, setPTone] = useState<AvencaBottleTone>('cobalt');
  const [pOpenedAt, setPOpenedAt] = useState('');
  const [pExpiresAt, setPExpiresAt] = useState('');
  const [pNotes, setPNotes] = useState('');

  // Turnos form
  const [stepProductId, setStepProductId] = useState('');
  const [stepDays, setStepDays] = useState<number[]>([...ALL_WEEKDAYS]);
  const [stepWait, setStepWait] = useState('0');
  const [stepInstruction, setStepInstruction] = useState('');
  const [editingStepId, setEditingStepId] = useState<string | null>(null);

  // History range
  const [histRange, setHistRange] = useState<14 | 30>(14);

  const show = useCallback((msg: string, tone: 'ok' | 'alert' = 'ok') => {
    setFeedback(msg);
    setFeedbackTone(tone);
    window.setTimeout(() => setFeedback(''), 3500);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch('/api/avenca', { cache: 'no-store' });
      const json = (await res.json()) as AvencaOverviewResponse & { error?: string };
      if (res.ok && json.ok) {
        setData(json);
        const activeProducts = json.products.filter((p) => p.status !== 'archived');
        if (!stepProductId && activeProducts[0]) {
          setStepProductId(activeProducts[0].id);
        }
      }
    } catch {
      show('Sem conexão ao carregar a Avenca.', 'alert');
    } finally {
      setLoading(false);
    }
  }, [show, stepProductId]);

  useEffect(() => {
    void loadData();
  }, [loadData, dataVersion]);

  const currentLog: D1AvencaLog | null = useMemo(() => {
    if (!data) return null;
    return shift === 'manha' ? data.todayLogs.manha : data.todayLogs.noite;
  }, [data, shift]);

  useEffect(() => {
    if (currentLog) {
      setCheckedIds(currentLog.completedStepIds);
    } else {
      setCheckedIds([]);
    }
  }, [currentLog]);

  const todaySteps = useMemo(() => {
    if (!data) return [];
    return filterAvencaStepsForShiftAndDay(data.steps, shift, data.todayWeekday);
  }, [data, shift]);

  const shiftStepsAll = useMemo(() => {
    if (!data) return [];
    return data.steps
      .filter((s) => s.shift === shift)
      .sort((a, b) => a.stepOrder - b.stepOrder);
  }, [data, shift]);

  const activeBancadaProducts = useMemo(
    () => (data?.products ?? []).filter((p) => p.status !== 'archived'),
    [data]
  );

  const filteredProducts = useMemo(() => {
    return (data?.products ?? []).filter((p) => {
      if (p.status !== prodStatusFilter) return false;
      if (prodCatFilter !== 'all' && p.category !== prodCatFilter) return false;
      return true;
    });
  }, [data, prodStatusFilter, prodCatFilter]);

  const adherenceDays = useMemo(() => {
    if (!data) return [];
    return buildAvencaAdherenceGrid(
      data.logs.map((l) => ({ businessDate: l.businessDate, shift: l.shift })),
      data.logicalToday,
      histRange
    );
  }, [data, histRange]);

  const adherenceStats = useMemo(() => {
    if (adherenceDays.length === 0) return { manhaPct: 0, noitePct: 0 };
    const manha = adherenceDays.filter((d) => d.manhaDone).length;
    const noite = adherenceDays.filter((d) => d.noiteDone).length;
    return {
      manhaPct: Math.round((manha / adherenceDays.length) * 100),
      noitePct: Math.round((noite / adherenceDays.length) * 100),
    };
  }, [adherenceDays]);

  // Guided routine timer
  const currentGuidedStep = todaySteps[guidedIdx] ?? null;

  useEffect(() => {
    if (!guidedOpen || !timerRunning) return;
    if (timerSecondsLeft <= 0) {
      setTimerRunning(false);
      return;
    }
    const id = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [guidedOpen, timerRunning, timerSecondsLeft]);

  function openGuidedRoutine() {
    setGuidedIdx(0);
    const firstWait = todaySteps[0]?.waitSeconds ?? 0;
    setTimerSecondsLeft(firstWait);
    setTimerRunning(false);
    setGuidedOpen(true);
  }

  function goToGuidedStep(nextIdx: number) {
    const step = todaySteps[nextIdx];
    setGuidedIdx(nextIdx);
    setTimerSecondsLeft(step?.waitSeconds ?? 0);
    setTimerRunning(false);
  }

  function toggleChecked(stepId: string) {
    setCheckedIds((prev) =>
      prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId]
    );
  }

  async function handleSaveShiftLog(overrideIds?: string[]) {
    if (!data || savingLog) return;
    setSavingLog(true);
    const completedStepIds = overrideIds ?? (checkedIds.length > 0 ? checkedIds : todaySteps.map((s) => s.id));
    try {
      const res = await fetch('/api/avenca/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessDate: data.logicalToday,
          shift,
          completedStepIds,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        eventId?: string;
        clientEventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        show(json.error ?? 'Erro ao salvar rotina.', 'alert');
        return;
      }
      setCheckedIds(completedStepIds);
      setGuidedOpen(false);
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: shift === 'manha' ? 'Avenca · Manhã' : 'Avenca · Noite',
          moduleId: 'avenca',
          queued: false,
        });
      }
      show(`Rotina ${shift === 'manha' ? 'da Manhã' : 'da Noite'} salva.`);
      notifyDataChanged();
      void refreshProgress();
      await loadData();
    } catch {
      show('Sem conexão ao salvar rotina.', 'alert');
    } finally {
      setSavingLog(false);
    }
  }

  async function handleDeleteLog(logId: string) {
    try {
      const res = await fetch(`/api/avenca/logs/${encodeURIComponent(logId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        show('Registro desfeito.');
        notifyDataChanged();
        void refreshProgress();
        await loadData();
      }
    } catch {
      show('Erro ao desfazer registro.', 'alert');
    }
  }

  function openNewProduct() {
    setEditingProductId(null);
    setPName('');
    setPBrand('');
    setPCategory('serum');
    setPStyle('dropper');
    setPTone('cobalt');
    setPOpenedAt(data?.logicalToday ?? '');
    setPExpiresAt('');
    setPNotes('');
    setProdSheetOpen(true);
  }

  function openEditProduct(p: D1AvencaProduct) {
    setEditingProductId(p.id);
    setPName(p.name);
    setPBrand(p.brand);
    setPCategory(p.category);
    setPStyle(p.bottleStyle);
    setPTone(p.bottleTone);
    setPOpenedAt(p.openedAt ?? '');
    setPExpiresAt(p.expiresAt ?? '');
    setPNotes(p.notes);
    setProdSheetOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!pName.trim()) return;
    try {
      const url = editingProductId
        ? `/api/avenca/products/${encodeURIComponent(editingProductId)}`
        : '/api/avenca/products';
      const res = await fetch(url, {
        method: editingProductId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pName.trim(),
          brand: pBrand.trim(),
          category: pCategory,
          bottleStyle: pStyle,
          bottleTone: pTone,
          openedAt: pOpenedAt || null,
          expiresAt: pExpiresAt || null,
          notes: pNotes.trim(),
        }),
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        show(json.error ?? 'Erro ao salvar produto.', 'alert');
        return;
      }
      setProdSheetOpen(false);
      show(editingProductId ? 'Produto atualizado.' : 'Produto adicionado à Bancada.');
      await loadData();
    } catch {
      show('Sem conexão ao salvar produto.', 'alert');
    }
  }

  async function handleProductAction(
    id: string,
    body: { action?: 'restock'; status?: AvencaProductStatus }
  ) {
    try {
      const res = await fetch(`/api/avenca/products/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        show(
          body.action === 'restock'
            ? 'Estoque renovado.'
            : body.status === 'low'
            ? 'Marcado como acabando.'
            : body.status === 'archived'
            ? 'Produto arquivado.'
            : 'Produto reativado.'
        );
        await loadData();
      }
    } catch {
      show('Erro ao atualizar produto.', 'alert');
    }
  }

  async function handleDeleteProduct(id: string) {
    try {
      const res = await fetch(`/api/avenca/products/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        show('Produto removido.');
        await loadData();
      }
    } catch {
      show('Erro ao remover produto.', 'alert');
    }
  }

  function toggleDay(dayIdx: number) {
    setStepDays((prev) => {
      if (prev.includes(dayIdx)) {
        const next = prev.filter((d) => d !== dayIdx);
        return next.length > 0 ? next : prev;
      }
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  }

  function startEditStep(step: D1AvencaStep) {
    setEditingStepId(step.id);
    setStepProductId(step.productId);
    setStepDays(step.daysOfWeek);
    setStepWait(String(step.waitSeconds));
    setStepInstruction(step.instruction);
  }

  function resetStepForm() {
    setEditingStepId(null);
    setStepDays([...ALL_WEEKDAYS]);
    setStepWait('0');
    setStepInstruction('');
  }

  async function handleSaveStep(e: React.FormEvent) {
    e.preventDefault();
    if (!stepProductId && !editingStepId) return;
    try {
      const url = editingStepId
        ? `/api/avenca/steps/${encodeURIComponent(editingStepId)}`
        : '/api/avenca/steps';
      const res = await fetch(url, {
        method: editingStepId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editingStepId
            ? {
                daysOfWeek: stepDays,
                waitSeconds: Math.max(0, Math.round(Number(stepWait) || 0)),
                instruction: stepInstruction.trim(),
              }
            : {
                productId: stepProductId,
                shift,
                daysOfWeek: stepDays,
                waitSeconds: Math.max(0, Math.round(Number(stepWait) || 0)),
                instruction: stepInstruction.trim(),
              }
        ),
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        show(json.error ?? 'Erro ao salvar etapa.', 'alert');
        return;
      }
      resetStepForm();
      show(editingStepId ? 'Etapa atualizada.' : 'Etapa adicionada ao turno.');
      await loadData();
    } catch {
      show('Sem conexão ao salvar etapa.', 'alert');
    }
  }

  async function handleReorderStep(stepId: string, direction: 'up' | 'down') {
    try {
      const res = await fetch(`/api/avenca/steps/${encodeURIComponent(stepId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ direction }),
      });
      if (res.ok) {
        await loadData();
      }
    } catch {
      show('Erro ao reordenar.', 'alert');
    }
  }

  async function handleDeleteStep(stepId: string) {
    try {
      const res = await fetch(`/api/avenca/steps/${encodeURIComponent(stepId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        if (editingStepId === stepId) resetStepForm();
        show('Etapa removida.');
        await loadData();
      }
    } catch {
      show('Erro ao remover etapa.', 'alert');
    }
  }

  const doneCount = todaySteps.filter((s) => checkedIds.includes(s.id)).length;

  return (
    <ModuleGuard moduleId="avenca">
      <PageHeader
        title="Avenca"
        subtitle="Rotina de pele, bancada e ciclos de ativos"
        backHref="/"
        right={
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Link href="/ajustes/regras?tab=avenca">
              <Button size="sm" variant="ghost">Regras</Button>
            </Link>
            {tab === 'bancada' ? (
              <Button size="sm" variant="primary" onClick={openNewProduct}>
                <Plus size={15} strokeWidth={2} aria-hidden="true" />
                <span>Produto</span>
              </Button>
            ) : null}
          </div>
        }
      />

      <div className={styles.page}>
        {feedback ? (
          <p
            className={`${styles.feedback} ${
              feedbackTone === 'alert' ? styles.toneAlert : styles.toneOk
            }`}
          >
            {feedback}
          </p>
        ) : null}

        <div className={styles.tabBar} role="tablist" aria-label="Abas da Avenca">
          {([
            ['hoje', 'Hoje'],
            ['bancada', 'Bancada'],
            ['turnos', 'Turnos'],
            ['historico', 'Histórico'],
          ] as [AvencaTab, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`${styles.tabBtn} ${tab === key ? styles.tabActive : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {loading && !data ? (
          <HubLoadingScreen variant="panel" label="Abrindo Avenca..." onRetry={() => void loadData()} />
        ) : tab === 'hoje' ? (
          <div className={styles.layoutGrid}>
            <div className={styles.stack}>
              <div className={styles.segmented} role="tablist" aria-label="Turno">
                <button
                  type="button"
                  role="tab"
                  aria-selected={shift === 'manha'}
                  className={`${styles.segBtn} ${shift === 'manha' ? styles.segActive : ''}`}
                  onClick={() => setShift('manha')}
                >
                  Manhã {data?.todayLogs.manha ? '✓' : ''}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={shift === 'noite'}
                  className={`${styles.segBtn} ${shift === 'noite' ? styles.segActive : ''}`}
                  onClick={() => setShift('noite')}
                >
                  Noite {data?.todayLogs.noite ? '✓' : ''}
                </button>
              </div>

              {todaySteps.length === 0 ? (
                <EmptyState
                  title="Nenhuma etapa agendada para hoje neste turno"
                  description="Adicione produtos na Bancada e configure os dias na aba Turnos."
                  action={
                    <Button variant="primary" onClick={() => setTab('bancada')}>
                      Ir para Bancada
                    </Button>
                  }
                />
              ) : (
                <div className={styles.stepList}>
                  {todaySteps.map((step) => {
                    const checked = checkedIds.includes(step.id);
                    return (
                      <button
                        key={step.id}
                        type="button"
                        className={styles.stepRow}
                        onClick={() => toggleChecked(step.id)}
                        aria-pressed={checked}
                      >
                        <span
                          className={`${styles.checkbox} ${checked ? styles.checkboxDone : ''}`}
                        >
                          {checked ? <Check size={14} strokeWidth={2.5} aria-hidden="true" /> : null}
                        </span>
                        <span className={styles.bottleWrap}>
                          <ProductBottle
                            style={step.bottleStyle}
                            tone={step.bottleTone}
                            size={30}
                          />
                        </span>
                        <span className={styles.stepCopy}>
                          <span
                            className={`${styles.stepTitle} ${
                              checked ? styles.stepTitleDone : ''
                            }`}
                          >
                            {step.productName}
                          </span>
                          <span className={styles.stepMeta}>
                            {step.productBrand ? `${step.productBrand} · ` : ''}
                            {getAvencaCategoryLabel(step.productCategory)}
                            {step.waitSeconds > 0 ? ` · pausa ${step.waitSeconds}s` : ''}
                          </span>
                          {step.instruction ? (
                            <span className={styles.stepNote}>{step.instruction}</span>
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <aside className={styles.stack}>
              <Card compact>
                <div className={styles.stack}>
                  <div className={styles.summaryRow}>
                    <span className={styles.summaryTitle}>
                      Turno · {shift === 'manha' ? 'Manhã' : 'Noite'}
                    </span>
                    <span className={styles.summaryMeta}>
                      {doneCount}/{todaySteps.length}
                    </span>
                  </div>
                  <ProgressBar
                    value={doneCount}
                    max={Math.max(1, todaySteps.length)}
                    thin
                    label="Progresso do turno"
                  />
                  {currentLog ? (
                    <>
                      <span className={styles.badgeOk}>Turno concluído hoje (+2 pts)</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        fullWidth
                        onClick={() => void handleDeleteLog(currentLog.id)}
                      >
                        <Undo2 size={14} strokeWidth={2} aria-hidden="true" />
                        <span>Desfazer turno</span>
                      </Button>
                    </>
                  ) : null}
                  {todaySteps.length > 0 ? (
                    <Button variant="secondary" fullWidth onClick={openGuidedRoutine}>
                      <Play size={15} strokeWidth={2} aria-hidden="true" />
                      <span>Modo Rotina Assistida</span>
                    </Button>
                  ) : null}
                  <Button
                    variant="primary"
                    fullWidth
                    disabled={savingLog}
                    onClick={() => void handleSaveShiftLog()}
                  >
                    {savingLog
                      ? 'Salvando...'
                      : currentLog
                      ? 'Atualizar etapas feitas'
                      : `Concluir ${shift === 'manha' ? 'Manhã' : 'Noite'}`}
                  </Button>
                </div>
              </Card>
            </aside>
          </div>
        ) : tab === 'bancada' ? (
          <div className={styles.stack}>
            <div className={styles.chipStrip}>
              {([
                ['active', 'Ativos'],
                ['low', 'Acabando'],
                ['archived', 'Arquivados'],
              ] as [AvencaProductStatus, string][]).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`${styles.chip} ${prodStatusFilter === key ? styles.chipActive : ''}`}
                  onClick={() => setProdStatusFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className={styles.chipStrip}>
              <button
                type="button"
                className={`${styles.chip} ${prodCatFilter === 'all' ? styles.chipActive : ''}`}
                onClick={() => setProdCatFilter('all')}
              >
                Todas categorias
              </button>
              {AVENCA_CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={`${styles.chip} ${prodCatFilter === c.key ? styles.chipActive : ''}`}
                  onClick={() => setProdCatFilter(c.key)}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {filteredProducts.length === 0 ? (
              <EmptyState
                title="Nenhum produto nesta visão"
                description="Cadastre os produtos da sua bancada com frascos visuais personalizados."
                action={
                  <Button variant="primary" onClick={openNewProduct}>
                    + Novo produto
                  </Button>
                }
              />
            ) : (
              <div className={styles.productsGrid}>
                {filteredProducts.map((p) => {
                  const expiry = getProductExpiryStatus(
                    p.expiresAt,
                    data?.logicalToday ?? '2027-01-01'
                  );
                  return (
                    <Card key={p.id} compact>
                      <div className={styles.stack}>
                        <div className={styles.productCardTop}>
                          <span className={styles.bottleWrap}>
                            <ProductBottle style={p.bottleStyle} tone={p.bottleTone} size={36} />
                          </span>
                          <div className={styles.productCopy}>
                            <span className={styles.stepTitle}>{p.name}</span>
                            <span className={styles.stepMeta}>
                              {p.brand ? `${p.brand} · ` : ''}
                              {getAvencaCategoryLabel(p.category)}
                            </span>
                            <div className={styles.productBadges}>
                              {p.status === 'low' ? (
                                <span className={styles.badgeWarn}>Acabando</span>
                              ) : null}
                              {p.restockCount > 0 ? (
                                <span className={styles.badgeOk}>
                                  {p.restockCount}x renovado
                                </span>
                              ) : null}
                              {expiry.status === 'expired' ? (
                                <span className={styles.badgeAlert}>Vencido</span>
                              ) : expiry.status === 'expiring_soon' ? (
                                <span className={styles.badgeWarn}>
                                  Vence em {expiry.daysRemaining}d
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                        {p.notes ? <p className={styles.stepNote}>{p.notes}</p> : null}
                        <div className={styles.productActions}>
                          {p.status === 'active' ? (
                            <button
                              type="button"
                              className={styles.miniBtn}
                              onClick={() => void handleProductAction(p.id, { status: 'low' })}
                            >
                              Marcar acabando
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className={styles.miniBtn}
                            onClick={() => void handleProductAction(p.id, { action: 'restock' })}
                          >
                            <RefreshCw size={12} strokeWidth={2} aria-hidden="true" />
                            <span>Renovar estoque</span>
                          </button>
                          <button
                            type="button"
                            className={styles.miniBtn}
                            onClick={() => openEditProduct(p)}
                          >
                            <Pencil size={12} strokeWidth={2} aria-hidden="true" />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            className={styles.miniBtn}
                            onClick={() =>
                              void handleProductAction(p.id, {
                                status: p.status === 'archived' ? 'active' : 'archived',
                              })
                            }
                          >
                            {p.status === 'archived' ? 'Reativar' : 'Arquivar'}
                          </button>
                          <button
                            type="button"
                            className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
                            onClick={() => void handleDeleteProduct(p.id)}
                          >
                            <Trash2 size={12} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        ) : tab === 'turnos' ? (
          <div className={styles.layoutGrid}>
            <div className={styles.stack}>
              <div className={styles.segmented} role="tablist" aria-label="Configurar turno">
                <button
                  type="button"
                  role="tab"
                  aria-selected={shift === 'manha'}
                  className={`${styles.segBtn} ${shift === 'manha' ? styles.segActive : ''}`}
                  onClick={() => {
                    setShift('manha');
                    resetStepForm();
                  }}
                >
                  Manhã
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={shift === 'noite'}
                  className={`${styles.segBtn} ${shift === 'noite' ? styles.segActive : ''}`}
                  onClick={() => {
                    setShift('noite');
                    resetStepForm();
                  }}
                >
                  Noite
                </button>
              </div>

              <SectionHeader title={`Sequência · ${shift === 'manha' ? 'Manhã' : 'Noite'}`} />
              {shiftStepsAll.length === 0 ? (
                <EmptyState
                  title="Turno vazio"
                  description="Escolha um produto ao lado para montar a ordem de aplicação."
                />
              ) : (
                <div className={styles.stepList}>
                  {shiftStepsAll.map((step, idx) => (
                    <div key={step.id} className={styles.turnoRow}>
                      <div className={styles.turnoLeft}>
                        <span className={styles.bottleWrap}>
                          <ProductBottle
                            style={step.bottleStyle}
                            tone={step.bottleTone}
                            size={28}
                          />
                        </span>
                        <div className={styles.stepCopy}>
                          <span className={styles.stepTitle}>
                            {idx + 1}. {step.productName}
                          </span>
                          <span className={styles.stepMeta}>
                            {formatDaysOfWeekShort(step.daysOfWeek)}
                            {step.waitSeconds > 0 ? ` · ${step.waitSeconds}s pausa` : ''}
                          </span>
                          {step.instruction ? (
                            <span className={styles.stepNote}>{step.instruction}</span>
                          ) : null}
                        </div>
                      </div>
                      <div className={styles.turnoActions}>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          disabled={idx === 0}
                          onClick={() => void handleReorderStep(step.id, 'up')}
                          aria-label="Subir etapa"
                        >
                          <ArrowUp size={15} strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          disabled={idx === shiftStepsAll.length - 1}
                          onClick={() => void handleReorderStep(step.id, 'down')}
                          aria-label="Descer etapa"
                        >
                          <ArrowDown size={15} strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => startEditStep(step)}
                          aria-label="Editar etapa"
                        >
                          <Pencil size={14} strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          className={`${styles.iconBtn} ${styles.miniBtnDanger}`}
                          onClick={() => void handleDeleteStep(step.id)}
                          aria-label="Remover etapa"
                        >
                          <Trash2 size={14} strokeWidth={2} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <aside className={styles.stack}>
              <Card compact>
                <form className={styles.stack} onSubmit={(e) => void handleSaveStep(e)}>
                  <SectionHeader
                    title={editingStepId ? 'Editar etapa' : `Adicionar em ${shift === 'manha' ? 'Manhã' : 'Noite'}`}
                  />
                  {activeBancadaProducts.length === 0 ? (
                    <p className={styles.statusNote}>
                      Adicione pelo menos 1 produto ativo na Bancada antes de configurar o turno.
                    </p>
                  ) : (
                    <>
                      <Select
                        id="step-product"
                        label="Produto"
                        value={stepProductId}
                        disabled={Boolean(editingStepId)}
                        onChange={(e) => setStepProductId(e.target.value)}
                      >
                        {activeBancadaProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.brand ? ` (${p.brand})` : ''}
                          </option>
                        ))}
                      </Select>

                      <div>
                        <span className={styles.fieldLabel}>Dias da semana (ciclo)</span>
                        <div className={styles.chipStrip}>
                          <button
                            type="button"
                            className={`${styles.chip} ${
                              stepDays.length === 7 ? styles.chipActive : ''
                            }`}
                            onClick={() => setStepDays([...ALL_WEEKDAYS])}
                          >
                            Todos os dias
                          </button>
                        </div>
                        <div className={styles.chipStrip} style={{ marginTop: 8 }}>
                          {AVENCA_WEEKDAYS.map((wd) => {
                            const active = stepDays.includes(wd.index);
                            return (
                              <button
                                key={wd.index}
                                type="button"
                                className={`${styles.dayChip} ${
                                  active ? styles.dayChipActive : ''
                                }`}
                                onClick={() => toggleDay(wd.index)}
                                title={wd.label}
                              >
                                {wd.short}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <Input
                        id="step-wait"
                        type="number"
                        min={0}
                        max={1800}
                        label="Tempo de pausa opcional (segundos)"
                        value={stepWait}
                        onChange={(e) => setStepWait(e.target.value)}
                      />

                      <Input
                        id="step-instruction"
                        label="Instrução curta"
                        placeholder="Ex.: 3 gotas no rosto seco"
                        value={stepInstruction}
                        onChange={(e) => setStepInstruction(e.target.value)}
                      />

                      <div className={styles.actionsRow}>
                        <Button type="submit" variant="primary" fullWidth>
                          {editingStepId ? 'Salvar etapa' : 'Adicionar ao turno'}
                        </Button>
                        {editingStepId ? (
                          <Button variant="ghost" fullWidth onClick={resetStepForm}>
                            Cancelar
                          </Button>
                        ) : null}
                      </div>
                    </>
                  )}
                </form>
              </Card>
            </aside>
          </div>
        ) : (
          <div className={styles.stack}>
            <div className={styles.segmented} role="tablist" aria-label="Período do histórico">
              <button
                type="button"
                role="tab"
                aria-selected={histRange === 14}
                className={`${styles.segBtn} ${histRange === 14 ? styles.segActive : ''}`}
                onClick={() => setHistRange(14)}
              >
                14 dias
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={histRange === 30}
                className={`${styles.segBtn} ${histRange === 30 ? styles.segActive : ''}`}
                onClick={() => setHistRange(30)}
              >
                30 dias
              </button>
            </div>

            <div className={styles.kpiRow}>
              <div className={styles.kpiBox}>
                <span className={styles.kpiLabel}>Aderência Manhã</span>
                <span className={styles.kpiValue}>{adherenceStats.manhaPct}%</span>
              </div>
              <div className={styles.kpiBox}>
                <span className={styles.kpiLabel}>Aderência Noite</span>
                <span className={styles.kpiValue}>{adherenceStats.noitePct}%</span>
              </div>
            </div>

            <Card compact>
              <div className={styles.stack}>
                <div className={styles.adherenceGrid}>
                  {adherenceDays.map((day) => (
                    <div key={day.date} className={styles.adherenceCell}>
                      <span className={styles.adherenceDate}>{day.date.slice(8, 10)}</span>
                      <span className={styles.adherenceDots}>
                        <span
                          className={`${styles.dot} ${day.manhaDone ? styles.dotManha : ''}`}
                          title={`${day.date} Manhã`}
                        />
                        <span
                          className={`${styles.dot} ${day.noiteDone ? styles.dotNoite : ''}`}
                          title={`${day.date} Noite`}
                        />
                      </span>
                    </div>
                  ))}
                </div>
                <div className={styles.legendRow}>
                  <span className={styles.legendItem}>
                    <span className={`${styles.dot} ${styles.dotManha}`} /> Manhã
                  </span>
                  <span className={styles.legendItem}>
                    <span className={`${styles.dot} ${styles.dotNoite}`} /> Noite
                  </span>
                </div>
              </div>
            </Card>

            <SectionHeader title="Registros recentes" />
            {(data?.logs ?? []).length === 0 ? (
              <EmptyState
                title="Sem registros ainda"
                description="Conclua sua rotina na aba Hoje para acompanhar seu histórico."
              />
            ) : (
              <div className={styles.stepList}>
                {(data?.logs ?? []).slice(0, 20).map((log) => (
                  <div key={log.id} className={styles.turnoRow}>
                    <div className={styles.stepCopy}>
                      <span className={styles.stepTitle}>
                        {log.shift === 'manha' ? 'Manhã' : 'Noite'} ·{' '}
                        {formatShortDate(log.businessDate)}
                      </span>
                      <span className={styles.stepMeta}>
                        {log.completedStepIds.length} etapa(s) concluída(s)
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
                      onClick={() => void handleDeleteLog(log.id)}
                    >
                      <Undo2 size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Desfazer</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Product create/edit Sheet */}
      <Sheet
        open={prodSheetOpen}
        onClose={() => setProdSheetOpen(false)}
        title={editingProductId ? 'Editar produto' : 'Novo produto na Bancada'}
      >
        <form className={styles.stack} onSubmit={(e) => void handleSaveProduct(e)}>
          <div className={styles.previewBanner}>
            <ProductBottle style={pStyle} tone={pTone} size={42} />
            <div className={styles.stepCopy}>
              <span className={styles.stepTitle}>{pName.trim() || 'Prévia do frasco'}</span>
              <span className={styles.stepMeta}>
                {pBrand.trim() ? `${pBrand.trim()} · ` : ''}
                {getAvencaCategoryLabel(pCategory)}
              </span>
            </div>
          </div>

          <Input
            id="av-p-name"
            label="Nome do produto"
            placeholder="Ex.: Niacinamida 10%"
            value={pName}
            onChange={(e) => setPName(e.target.value)}
            required
          />
          <div className={styles.formGrid2}>
            <Input
              id="av-p-brand"
              label="Marca"
              placeholder="Ex.: Principia"
              value={pBrand}
              onChange={(e) => setPBrand(e.target.value)}
            />
            <Select
              id="av-p-cat"
              label="Categoria"
              value={pCategory}
              onChange={(e) => setPCategory(e.target.value as AvencaProductCategory)}
            >
              {AVENCA_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <span className={styles.fieldLabel}>Formato do frasco</span>
            <div className={styles.chipStrip}>
              {AVENCA_BOTTLE_STYLES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`${styles.chip} ${pStyle === s.key ? styles.chipActive : ''}`}
                  onClick={() => setPStyle(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className={styles.fieldLabel}>Cor do frasco</span>
            <div className={styles.chipStrip}>
              {AVENCA_BOTTLE_TONES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={`${styles.chip} ${pTone === t.key ? styles.chipActive : ''}`}
                  onClick={() => setPTone(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.formGrid2}>
            <Input
              id="av-p-open"
              type="date"
              label="Aberto em"
              value={pOpenedAt}
              onChange={(e) => setPOpenedAt(e.target.value)}
            />
            <Input
              id="av-p-exp"
              type="date"
              label="Validade"
              value={pExpiresAt}
              onChange={(e) => setPExpiresAt(e.target.value)}
            />
          </div>

          <Textarea
            id="av-p-notes"
            label="Notas (opcional)"
            placeholder="Reações, combinação com outros ativos..."
            value={pNotes}
            onChange={(e) => setPNotes(e.target.value)}
          />

          <div className={styles.actionsRow}>
            <Button variant="ghost" onClick={() => setProdSheetOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" fullWidth>
              {editingProductId ? 'Salvar alterações' : 'Adicionar produto'}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Guided Routine Sheet */}
      <Sheet
        open={guidedOpen}
        onClose={() => {
          setGuidedOpen(false);
          setTimerRunning(false);
        }}
        title={`Rotina assistida · ${shift === 'manha' ? 'Manhã' : 'Noite'}`}
      >
        {currentGuidedStep ? (
          <div className={styles.guidedBox}>
            <span className={styles.guidedStepLabel}>
              Passo {guidedIdx + 1} de {todaySteps.length}
            </span>
            <ProductBottle
              style={currentGuidedStep.bottleStyle}
              tone={currentGuidedStep.bottleTone}
              size={64}
            />
            <h3 className={styles.guidedTitle}>{currentGuidedStep.productName}</h3>
            <p className={styles.stepMeta}>
              {currentGuidedStep.productBrand ? `${currentGuidedStep.productBrand} · ` : ''}
              {getAvencaCategoryLabel(currentGuidedStep.productCategory)}
            </p>
            {currentGuidedStep.instruction ? (
              <p className={styles.statusNote}>{currentGuidedStep.instruction}</p>
            ) : null}

            {currentGuidedStep.waitSeconds > 0 ? (
              <div className={styles.timerBox}>
                <span className={styles.stepMeta}>
                  <Clock size={12} strokeWidth={2} aria-hidden="true" /> Pausa sugerida
                </span>
                <span className={styles.timerValue}>{timerSecondsLeft}s</span>
                <div className={styles.actionsRow}>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      if (timerSecondsLeft === 0) {
                        setTimerSecondsLeft(currentGuidedStep.waitSeconds);
                      }
                      setTimerRunning((r) => !r);
                    }}
                  >
                    {timerRunning ? 'Pausar' : timerSecondsLeft === 0 ? 'Reiniciar' : 'Iniciar pausa'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setTimerRunning(false);
                      setTimerSecondsLeft(0);
                    }}
                  >
                    Pular
                  </Button>
                </div>
              </div>
            ) : null}

            <div className={styles.actionsRow} style={{ width: '100%' }}>
              <Button
                variant="ghost"
                disabled={guidedIdx === 0}
                onClick={() => goToGuidedStep(guidedIdx - 1)}
              >
                Anterior
              </Button>
              {guidedIdx < todaySteps.length - 1 ? (
                <Button
                  variant="primary"
                  fullWidth
                  onClick={() => {
                    const stepId = currentGuidedStep.id;
                    setCheckedIds((prev) => (prev.includes(stepId) ? prev : [...prev, stepId]));
                    goToGuidedStep(guidedIdx + 1);
                  }}
                >
                  Próximo passo
                </Button>
              ) : (
                <Button
                  variant="primary"
                  fullWidth
                  disabled={savingLog}
                  onClick={() => {
                    const allIds = todaySteps.map((s) => s.id);
                    void handleSaveShiftLog(allIds);
                  }}
                >
                  {savingLog ? 'Concluindo...' : 'Concluir rotina'}
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </Sheet>
    </ModuleGuard>
  );
}
