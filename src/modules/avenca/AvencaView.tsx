'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { getCurrentTurn } from '@/core/time';
import type { DayTurn } from '@/core/types';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Avenca.module.scss';

export function AvencaView() {
  const {
    state,
    logicalToday,
    streak,
    toggleAvencaStep,
    completeAvencaTurn,
    addAvencaStep,
    updateAvencaStep,
    deleteAvencaStep,
  } = useHub();

  const [turn, setTurn] = useState<DayTurn>(() => getCurrentTurn());
  const [manageMode, setManageMode] = useState(false);
  const [newStepTitle, setNewStepTitle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const turnSteps = useMemo(
    () =>
      state.avencaSteps
        .filter((s) => s.turn === turn)
        .sort((a, b) => a.order - b.order),
    [state.avencaSteps, turn]
  );

  const checkedIds = state.avencaDays[logicalToday]?.checkedStepIds ?? [];
  const doneCount = turnSteps.filter((s) => checkedIds.includes(s.id)).length;
  const allTurnDone = turnSteps.length > 0 && doneCount === turnSteps.length;

  function handleAddStep(e: React.FormEvent) {
    e.preventDefault();
    if (!newStepTitle.trim()) return;
    addAvencaStep(turn, newStepTitle);
    setNewStepTitle('');
  }

  function startEdit(id: string, title: string) {
    setEditingId(id);
    setEditingTitle(title);
  }

  function commitEdit(id: string) {
    if (editingTitle.trim()) {
      updateAvencaStep(id, { title: editingTitle });
    }
    setEditingId(null);
    setEditingTitle('');
  }

  return (
    <ModuleGuard moduleId="avenca">
      <PageHeader
        title="Avenca Lite"
        subtitle={`Hoje: ${streak.todayByModule.avenca}/${state.settings.moduleWeights.avenca} pts`}
        backHref="/"
        right={
          <Button size="sm" onClick={() => setManageMode((m) => !m)}>
            {manageMode ? 'Concluir' : 'Gerenciar'}
          </Button>
        }
      />

      <div className={styles.page}>
        <div className={styles.segmented} role="tablist" aria-label="Selecionar turno">
          <button
            type="button"
            role="tab"
            aria-selected={turn === 'manha'}
            className={`${styles.segBtn} ${turn === 'manha' ? styles.segActive : ''}`}
            onClick={() => setTurn('manha')}
          >
            Manhã
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={turn === 'noite'}
            className={`${styles.segBtn} ${turn === 'noite' ? styles.segActive : ''}`}
            onClick={() => setTurn('noite')}
          >
            Noite
          </button>
        </div>

        <Card compact>
          <div className={styles.manageCard}>
            <div className={styles.summaryRow}>
              <span className={styles.statusNote}>
                {allTurnDone
                  ? 'Turno completo'
                  : 'Parcial vale 1 pt · Turno completo vale 2 pts'}
              </span>
              <span className={styles.summaryMeta}>
                {doneCount}/{turnSteps.length}
              </span>
            </div>
            <ProgressBar
              value={doneCount}
              max={Math.max(1, turnSteps.length)}
              thin
              label="Progresso do turno"
            />
            {turnSteps.length > 0 && !allTurnDone ? (
              <Button variant="primary" fullWidth onClick={() => completeAvencaTurn(turn)}>
                Concluir turno ({turn === 'manha' ? 'Manhã' : 'Noite'})
              </Button>
            ) : null}
          </div>
        </Card>

        {!manageMode ? (
          <>
            <SectionHeader title={`Checklist · ${turn === 'manha' ? 'Manhã' : 'Noite'}`} />
            {turnSteps.length === 0 ? (
              <EmptyState
                title="Sem passos neste turno"
                description="Toque em Gerenciar para adicionar etapas da rotina."
                action={
                  <Button variant="primary" onClick={() => setManageMode(true)}>
                    Adicionar passo
                  </Button>
                }
              />
            ) : (
              <div className={styles.checkList}>
                {turnSteps.map((step) => {
                  const checked = checkedIds.includes(step.id);
                  return (
                    <button
                      key={step.id}
                      type="button"
                      className={styles.checkRow}
                      onClick={() => toggleAvencaStep(step.id)}
                      aria-pressed={checked}
                    >
                      <span className={`${styles.checkbox} ${checked ? styles.checkboxDone : ''}`}>
                        {checked ? <Check size={14} strokeWidth={2.5} aria-hidden="true" /> : null}
                      </span>
                      <span className={`${styles.stepTitle} ${checked ? styles.stepTitleDone : ''}`}>
                        {step.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <Card>
            <div className={styles.manageCard}>
              <SectionHeader title={`Gerenciar rotina (${turn === 'manha' ? 'Manhã' : 'Noite'})`} />

              <form onSubmit={handleAddStep} className={styles.addRow}>
                <div className={styles.addInputWrap}>
                  <Input
                    id="avenca-new-step"
                    label="Novo passo"
                    placeholder="Ex.: Passar protetor labial"
                    value={newStepTitle}
                    onChange={(e) => setNewStepTitle(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="primary" aria-label="Adicionar passo">
                  <Plus size={18} strokeWidth={1.75} />
                </Button>
              </form>

              <div>
                {turnSteps.length === 0 ? (
                  <p className={styles.statusNote}>Nenhum passo neste turno.</p>
                ) : (
                  turnSteps.map((step) => (
                    <div key={step.id} className={styles.manageRow}>
                      {editingId === step.id ? (
                        <div className={styles.editForm}>
                          <Input
                            id={`edit-${step.id}`}
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                          />
                          <div className={styles.editActions}>
                            <Button size="sm" variant="primary" onClick={() => commitEdit(step.id)}>
                              Salvar
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                              Cancelar
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <span className={styles.manageTitle}>{step.title}</span>
                          <div className={styles.manageActions}>
                            <button
                              type="button"
                              className={styles.miniBtn}
                              onClick={() =>
                                updateAvencaStep(step.id, {
                                  turn: step.turn === 'manha' ? 'noite' : 'manha',
                                })
                              }
                              aria-label={`Mover ${step.title} para ${step.turn === 'manha' ? 'Noite' : 'Manhã'}`}
                              title="Alternar turno"
                            >
                              <ArrowLeftRight size={14} strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              className={styles.miniBtn}
                              onClick={() => startEdit(step.id, step.title)}
                              aria-label={`Editar ${step.title}`}
                            >
                              <Pencil size={14} strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
                              onClick={() => deleteAvencaStep(step.id)}
                              aria-label={`Remover ${step.title}`}
                            >
                              <Trash2 size={14} strokeWidth={1.75} />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </Card>
        )}
      </div>
    </ModuleGuard>
  );
}
