'use client';

import React, { useMemo, useState } from 'react';
import { Check, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { getStreakModules } from '@/core/moduleRegistry';
import type { Goal, GoalKind, GoalPeriod, ModuleId } from '@/core/types';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Sheet } from '@/components/ui/Sheet';
import { computeGoalProgress } from './logic';
import styles from './Goals.module.scss';

type FilterKind = 'all' | 'frequency' | 'milestone';

export function GoalsView() {
  const { state, logicalToday, saveGoal, adjustGoalCurrent, toggleGoalCompleted, deleteGoal } =
    useHub();
  const [filter, setFilter] = useState<FilterKind>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<GoalKind>('frequency');
  const [moduleId, setModuleId] = useState<ModuleId>('academia');
  const [period, setPeriod] = useState<GoalPeriod>('week');
  const [target, setTarget] = useState('4');
  const [current, setCurrent] = useState('0');
  const [unit, setUnit] = useState('dias');
  const [deadline, setDeadline] = useState('');

  const streakModules = useMemo(() => getStreakModules(), []);

  const computed = useMemo(
    () =>
      state.goals
        .map((g) => computeGoalProgress(g, state.events, logicalToday))
        .filter((item) => (filter === 'all' ? true : item.goal.kind === filter)),
    [state.goals, state.events, logicalToday, filter]
  );

  function openCreate() {
    setEditingId(undefined);
    setTitle('');
    setKind('frequency');
    setModuleId('academia');
    setPeriod('week');
    setTarget('4');
    setCurrent('0');
    setUnit('dias');
    setDeadline('');
    setSheetOpen(true);
  }

  function openEdit(goal: Goal) {
    setEditingId(goal.id);
    setTitle(goal.title);
    setKind(goal.kind);
    setModuleId(goal.moduleId ?? 'academia');
    setPeriod(goal.period ?? 'week');
    setTarget(String(goal.target));
    setCurrent(String(goal.current));
    setUnit(goal.unit);
    setDeadline(goal.deadline ?? '');
    setSheetOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    saveGoal({
      id: editingId,
      title,
      kind,
      moduleId: kind === 'frequency' ? moduleId : undefined,
      period: kind === 'frequency' ? period : undefined,
      target: Number(target) || 1,
      current: kind === 'milestone' ? Number(current) || 0 : 0,
      unit: kind === 'frequency' ? 'dias' : unit || 'un.',
      deadline: kind === 'milestone' && deadline ? deadline : undefined,
    });
    setSheetOpen(false);
  }

  return (
    <>
      <PageHeader
        title="Metas"
        subtitle="Frequência automática e marcos manuais"
        right={
          <button type="button" className={styles.addHeaderBtn} onClick={openCreate}>
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Nova</span>
          </button>
        }
      />

      <div className={styles.page}>
        <div className={styles.filterRow} role="tablist" aria-label="Filtrar metas">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'frequency', label: 'Frequência' },
              { id: 'milestone', label: 'Marcos' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              className={`${styles.filterBtn} ${filter === tab.id ? styles.filterActive : ''}`}
              onClick={() => setFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {computed.length === 0 ? (
          <EmptyState
            title="Nenhuma meta neste filtro"
            description="Crie uma meta de frequência ligada aos módulos ou um marco manual com prazo."
            action={
              <Button variant="primary" onClick={openCreate}>
                Criar meta
              </Button>
            }
          />
        ) : (
          <div className={styles.list}>
            {computed.map((item) => {
              const { goal } = item;
              return (
                <Card key={goal.id} className={styles.goalCard}>
                  <div className={styles.goalHeader}>
                    <div className={styles.goalTitleWrap}>
                      <h2 className={styles.goalTitle}>{goal.title}</h2>
                      <p className={styles.goalMeta}>{item.metaLabel}</p>
                    </div>
                    <span className={`${styles.statusText} ${item.done ? styles.statusDone : ''}`}>
                      {item.done ? 'Batida' : `${item.percent}%`}
                    </span>
                  </div>

                  <div className={styles.progressRow}>
                    <ProgressBar value={item.current} max={item.target} thin label={goal.title} />
                    <div className={styles.progressNumbers}>
                      <span className={styles.progressValue}>
                        {item.current} / {item.target} {goal.unit}
                      </span>
                      <span>
                        {goal.kind === 'frequency'
                          ? 'Calculado pelos check-ins'
                          : goal.deadline
                          ? `Prazo: ${goal.deadline}`
                          : 'Sem prazo'}
                      </span>
                    </div>
                  </div>

                  <div className={styles.actionsRow}>
                    {goal.kind === 'milestone' ? (
                      <div className={styles.milestoneControls}>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => adjustGoalCurrent(goal.id, -1)}
                          aria-label={`Diminuir progresso de ${goal.title}`}
                        >
                          <Minus size={16} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => adjustGoalCurrent(goal.id, 1)}
                          aria-label={`Aumentar progresso de ${goal.title}`}
                        >
                          <Plus size={16} strokeWidth={1.75} />
                        </button>
                        <Button
                          size="sm"
                          variant={goal.completed ? 'primary' : 'secondary'}
                          onClick={() => toggleGoalCompleted(goal.id)}
                        >
                          <Check size={15} strokeWidth={1.75} aria-hidden="true" />
                          <span>{goal.completed ? 'Concluída' : 'Concluir'}</span>
                        </Button>
                      </div>
                    ) : (
                      <span className={styles.goalMeta}>Vínculo automático ativo</span>
                    )}

                    <div className={styles.milestoneControls}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => openEdit(goal)}
                        aria-label={`Editar ${goal.title}`}
                      >
                        <Pencil size={15} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                        onClick={() => deleteGoal(goal.id)}
                        aria-label={`Remover ${goal.title}`}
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
        <form onSubmit={handleSubmit} className={styles.form}>
          <Input
            id="goal-title"
            label="Título"
            placeholder="Ex.: Treinar 4x por semana"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <Select
            id="goal-kind"
            label="Tipo de meta"
            value={kind}
            onChange={(e) => setKind(e.target.value as GoalKind)}
          >
            <option value="frequency">Frequência (ligada aos check-ins)</option>
            <option value="milestone">Marco / Projeto manual</option>
          </Select>

          {kind === 'frequency' ? (
            <>
              <div className={styles.row2}>
                <Select
                  id="goal-module"
                  label="Módulo vinculado"
                  value={moduleId}
                  onChange={(e) => setModuleId(e.target.value as ModuleId)}
                >
                  {streakModules.map((mod) => (
                    <option key={mod.id} value={mod.id}>
                      {mod.shortName}
                    </option>
                  ))}
                </Select>

                <Select
                  id="goal-period"
                  label="Período"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as GoalPeriod)}
                >
                  <option value="week">Semana</option>
                  <option value="month">Mês</option>
                </Select>
              </div>

              <Input
                id="goal-target-freq"
                type="number"
                min={1}
                max={31}
                label="Quantos dias no período"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                required
              />
            </>
          ) : (
            <>
              <div className={styles.row2}>
                <Input
                  id="goal-current"
                  type="number"
                  min={0}
                  label="Atual"
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                />
                <Input
                  id="goal-target-mil"
                  type="number"
                  min={1}
                  label="Alvo"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  required
                />
              </div>

              <div className={styles.row2}>
                <Input
                  id="goal-unit"
                  label="Unidade"
                  placeholder="Ex.: livros, meses"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                />
                <Input
                  id="goal-deadline"
                  type="date"
                  label="Prazo (opcional)"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>
            </>
          )}

          <div className={styles.sheetFooter}>
            <Button type="submit" variant="primary" fullWidth>
              {editingId ? 'Salvar alterações' : 'Criar meta'}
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
