'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, Check, Minus, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import type { D1Goal, GoalModuleKey, GoalPeriodType, GoalStatus } from '@/core/sprint2/types';
import { formatShortDate } from '@/core/time';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Sheet } from '@/components/ui/Sheet';
import styles from './Goals.module.scss';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';

type StatusFilter = 'active' | 'completed' | 'archived' | 'all';
type ModuleFilter = 'all' | GoalModuleKey;

const MODULE_LABELS: Record<GoalModuleKey, string> = {
  academia: 'Academia',
  leitura: 'Leitura',
  companero: 'Compañero',
  geral: 'Geral',
};

const PERIOD_LABELS: Record<GoalPeriodType, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  monthly: 'Mensal',
  total: 'Total',
};

export function GoalsView() {
  const { notifyDataChanged, refreshProgress } = useSession();
  const [goals, setGoals] = useState<D1Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [moduleFilter, setModuleFilter] = useState<ModuleFilter>('all');

  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [moduleKey, setModuleKey] = useState<GoalModuleKey>('academia');
  const [periodType, setPeriodType] = useState<GoalPeriodType>('weekly');
  const [targetValue, setTargetValue] = useState('4');
  const [currentValue, setCurrentValue] = useState('0');
  const [unit, setUnit] = useState('sessões');
  const [deadlineDate, setDeadlineDate] = useState('');

  const loadGoals = useCallback(async () => {
    try {
      setError('');
      const res = await fetch('/api/goals', { cache: 'no-store' });
      const data = (await res.json()) as { ok: boolean; goals?: D1Goal[]; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Erro ao carregar metas.');
        return;
      }
      setGoals(data.goals ?? []);
    } catch {
      setError('Sem conexão ao carregar metas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGoals();
  }, [loadGoals]);

  const filtered = useMemo(
    () =>
      goals.filter((g) => {
        if (statusFilter !== 'all' && g.status !== statusFilter) return false;
        if (moduleFilter !== 'all' && g.moduleKey !== moduleFilter) return false;
        return true;
      }),
    [goals, statusFilter, moduleFilter]
  );

  function openCreate() {
    setEditingId(null);
    setTitle('');
    setModuleKey('academia');
    setPeriodType('weekly');
    setTargetValue('4');
    setCurrentValue('0');
    setUnit('sessões');
    setDeadlineDate('');
    setSheetOpen(true);
  }

  function openEdit(goal: D1Goal) {
    setEditingId(goal.id);
    setTitle(goal.title);
    setModuleKey(goal.moduleKey);
    setPeriodType(goal.periodType);
    setTargetValue(String(goal.targetValue));
    setCurrentValue(String(goal.currentValue));
    setUnit(goal.unit);
    setDeadlineDate(goal.deadlineDate ?? '');
    setSheetOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        title: title.trim(),
        moduleKey,
        periodType,
        targetValue: Number(targetValue) || 1,
        currentValue: Math.max(0, Number(currentValue) || 0),
        unit: unit.trim() || 'un.',
        deadlineDate: deadlineDate || null,
      };
      const res = await fetch(editingId ? `/api/goals/${editingId}` : '/api/goals', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Erro ao salvar meta.');
        return;
      }
      setSheetOpen(false);
      await loadGoals();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setError('Sem conexão ao salvar meta.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelta(goal: D1Goal, delta: number) {
    try {
      const res = await fetch(`/api/goals/${goal.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta }),
      });
      const data = (await res.json()) as { ok: boolean; goal?: D1Goal };
      if (res.ok && data.ok && data.goal) {
        setGoals((prev) => prev.map((g) => (g.id === goal.id ? data.goal! : g)));
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      setError('Erro ao atualizar progresso.');
    }
  }

  async function handleStatus(goal: D1Goal, status: GoalStatus) {
    try {
      const res = await fetch(`/api/goals/${goal.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { ok: boolean; goal?: D1Goal };
      if (res.ok && data.ok && data.goal) {
        setGoals((prev) => prev.map((g) => (g.id === goal.id ? data.goal! : g)));
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      setError('Erro ao alterar status.');
    }
  }

  async function handleDelete(goal: D1Goal) {
    try {
      const res = await fetch(`/api/goals/${goal.id}`, { method: 'DELETE' });
      if (res.ok) {
        setGoals((prev) => prev.filter((g) => g.id !== goal.id));
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      setError('Erro ao excluir meta.');
    }
  }

  return (
    <>
      <PageHeader
        title="Metas"
        subtitle="Acompanhamento real salvo no D1"
        backHref="/progresso"
        right={
          <button type="button" className={styles.addHeaderBtn} onClick={openCreate}>
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Nova</span>
          </button>
        }
      />

      <div className={styles.page}>
        <div className={styles.filterRow} role="tablist" aria-label="Filtrar por status">
          {(
            [
              { id: 'active', label: 'Ativas' },
              { id: 'completed', label: 'Concluídas' },
              { id: 'archived', label: 'Arquivadas' },
              { id: 'all', label: 'Todas' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              className={`${styles.filterBtn} ${statusFilter === tab.id ? styles.filterActive : ''}`}
              onClick={() => setStatusFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className={styles.chipRow} aria-label="Filtrar por módulo">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'academia', label: 'Academia' },
              { id: 'leitura', label: 'Leitura' },
              { id: 'companero', label: 'Compañero' },
              { id: 'geral', label: 'Geral' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={`${styles.chip} ${moduleFilter === chip.id ? styles.chipActive : ''}`}
              onClick={() => setModuleFilter(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {error ? <p className={styles.errorText}>{error}</p> : null}

        {loading ? (
          <HubLoadingScreen variant="panel" label="Carregando metas..." onRetry={() => void loadGoals()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Nenhuma meta neste filtro"
            description="Crie uma meta para Academia, Leitura, Compañero ou objetivos gerais."
            action={
              <Button variant="primary" onClick={openCreate}>
                Criar meta
              </Button>
            }
          />
        ) : (
          <div className={styles.list}>
            {filtered.map((goal) => {
              const pct = Math.min(
                100,
                Math.round((goal.currentValue / Math.max(0.01, goal.targetValue)) * 100)
              );
              const done = goal.status === 'completed';
              return (
                <Card key={goal.id} className={styles.goalCard}>
                  <div className={styles.goalHeader}>
                    <div className={styles.goalTitleWrap}>
                      <h2 className={styles.goalTitle}>{goal.title}</h2>
                      <p className={styles.goalMeta}>
                        {MODULE_LABELS[goal.moduleKey]} · {PERIOD_LABELS[goal.periodType]}
                        {goal.deadlineDate ? ` · Prazo ${formatShortDate(goal.deadlineDate)}` : ''}
                      </p>
                    </div>
                    <span
                      className={`${styles.statusText} ${
                        done
                          ? styles.statusDone
                          : goal.status === 'archived'
                          ? styles.statusArchived
                          : ''
                      }`}
                    >
                      {done ? 'Concluída' : goal.status === 'archived' ? 'Arquivada' : `${pct}%`}
                    </span>
                  </div>

                  <div className={styles.progressRow}>
                    <ProgressBar
                      value={goal.currentValue}
                      max={goal.targetValue}
                      thin
                      label={goal.title}
                    />
                    <div className={styles.progressNumbers}>
                      <span className={styles.progressValue}>
                        {goal.currentValue} / {goal.targetValue} {goal.unit}
                      </span>
                      <span>{pct}%</span>
                    </div>
                  </div>

                  <div className={styles.actionsRow}>
                    <div className={styles.milestoneControls}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => void handleDelta(goal, -1)}
                        aria-label={`Diminuir progresso de ${goal.title}`}
                        disabled={goal.currentValue <= 0}
                      >
                        <Minus size={16} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => void handleDelta(goal, 1)}
                        aria-label={`Aumentar progresso de ${goal.title}`}
                      >
                        <Plus size={16} strokeWidth={1.75} />
                      </button>
                      {goal.status === 'active' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleStatus(goal, 'completed')}
                        >
                          <Check size={15} strokeWidth={1.75} aria-hidden="true" />
                          <span>Concluir</span>
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleStatus(goal, 'active')}
                        >
                          <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
                          <span>Reabrir</span>
                        </Button>
                      )}
                    </div>

                    <div className={styles.milestoneControls}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => openEdit(goal)}
                        aria-label={`Editar ${goal.title}`}
                        title="Editar"
                      >
                        <Pencil size={15} strokeWidth={1.75} />
                      </button>
                      {goal.status !== 'archived' ? (
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => void handleStatus(goal, 'archived')}
                          aria-label={`Arquivar ${goal.title}`}
                          title="Arquivar"
                        >
                          <Archive size={15} strokeWidth={1.75} />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                        onClick={() => void handleDelete(goal)}
                        aria-label={`Excluir ${goal.title}`}
                        title="Excluir"
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingId ? 'Editar meta' : 'Nova meta'}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className={styles.form}>
          <Input
            id="goal-title"
            label="Título"
            placeholder="Ex.: Treinar 4x por semana"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div className={styles.row2}>
            <Select
              id="goal-module"
              label="Módulo"
              value={moduleKey}
              onChange={(e) => setModuleKey(e.target.value as GoalModuleKey)}
            >
              <option value="academia">Academia</option>
              <option value="leitura">Leitura</option>
              <option value="companero">Compañero</option>
              <option value="geral">Geral</option>
            </Select>

            <Select
              id="goal-period"
              label="Período"
              value={periodType}
              onChange={(e) => setPeriodType(e.target.value as GoalPeriodType)}
            >
              <option value="daily">Diária</option>
              <option value="weekly">Semanal</option>
              <option value="monthly">Mensal</option>
              <option value="total">Total</option>
            </Select>
          </div>

          <div className={styles.row2}>
            <Input
              id="goal-current"
              type="number"
              min={0}
              step="any"
              label="Atual"
              value={currentValue}
              onChange={(e) => setCurrentValue(e.target.value)}
            />
            <Input
              id="goal-target"
              type="number"
              min={1}
              step="any"
              label="Alvo"
              value={targetValue}
              onChange={(e) => setTargetValue(e.target.value)}
              required
            />
          </div>

          <div className={styles.row2}>
            <Input
              id="goal-unit"
              label="Unidade"
              placeholder="Ex.: sessões, págs, livros"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
            <Input
              id="goal-deadline"
              type="date"
              label="Prazo (opcional)"
              value={deadlineDate}
              onChange={(e) => setDeadlineDate(e.target.value)}
            />
          </div>

          <div className={styles.sheetFooter}>
            <Button type="submit" variant="primary" fullWidth disabled={saving}>
              {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Criar meta'}
            </Button>
            <Button variant="ghost" fullWidth onClick={() => setSheetOpen(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
