'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Plus, Send, Trash2, UserRound } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { buildInaraTelegramPreview } from '@/core/notifications';
import { formatShortDate } from '@/core/time';
import type { InaraAssignee, InaraRecurrence } from '@/core/types';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Sheet } from '@/components/ui/Sheet';
import styles from './Inara.module.scss';

type TaskFilter = 'all' | 'pending' | 'done' | 'owner' | 'resident';

export function InaraView() {
  const {
    state,
    logicalToday,
    streak,
    addInaraTask,
    toggleInaraTask,
    deleteInaraTask,
    dispatchNotification,
  } = useHub();

  const [filter, setFilter] = useState<TaskFilter>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [recurrence, setRecurrence] = useState<InaraRecurrence>('Semanal');
  const [assignee, setAssignee] = useState<InaraAssignee>('Você');
  const [dueDate, setDueDate] = useState(logicalToday);
  const [feedback, setFeedback] = useState('');

  const filteredTasks = useMemo(() => {
    return state.inaraTasks.filter((t) => {
      switch (filter) {
        case 'pending':
          return !t.completed;
        case 'done':
          return t.completed;
        case 'owner':
          return t.assignee === 'Você';
        case 'resident':
          return t.assignee === 'Morador';
        default:
          return true;
      }
    });
  }, [state.inaraTasks, filter]);

  const telegramPreview = useMemo(
    () => buildInaraTelegramPreview(state.inaraTasks, logicalToday),
    [state.inaraTasks, logicalToday]
  );

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    addInaraTask({ title, recurrence, assignee, dueDate: dueDate || logicalToday });
    setTitle('');
    setSheetOpen(false);
  }

  function handleSimulateTelegram() {
    dispatchNotification({
      channel: 'telegram',
      subject: 'Aviso da casa (Inara)',
      body: telegramPreview,
    });
    setFeedback('Envio simulado registrado no log de notificações (/sistema).');
    window.setTimeout(() => setFeedback(''), 3000);
  }

  async function handleCopyPreview() {
    try {
      await navigator.clipboard.writeText(telegramPreview);
      setFeedback('Texto copiado.');
    } catch {
      setFeedback('Não foi possível copiar automaticamente.');
    }
    window.setTimeout(() => setFeedback(''), 2500);
  }

  return (
    <ModuleGuard moduleId="inara">
      <PageHeader
        title="Inara Lite"
        subtitle={`Hoje: ${streak.todayByModule.inara}/${state.settings.moduleWeights.inara} pt`}
        backHref="/"
        right={
          <Button
            size="sm"
            onClick={() => {
              setDueDate(logicalToday);
              setSheetOpen(true);
            }}
          >
            <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Tarefa</span>
          </Button>
        }
      />

      <div className={styles.page}>
        <div className={styles.filterStrip} role="tablist" aria-label="Filtrar tarefas">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'pending', label: 'Pendentes' },
              { id: 'done', label: 'Concluídas' },
              { id: 'owner', label: 'Você' },
              { id: 'resident', label: 'Morador' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              className={`${styles.filterChip} ${filter === item.id ? styles.filterActive : ''}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {filteredTasks.length === 0 ? (
          <EmptyState
            title="Nenhuma tarefa neste filtro"
            description="Ajuste o filtro ou crie uma tarefa recorrente ou pontual."
          />
        ) : (
          <div className={styles.list}>
            {filteredTasks.map((task) => {
              const isOverdue = !task.completed && task.dueDate < logicalToday;
              return (
                <div key={task.id} className={styles.taskRow}>
                  <button
                    type="button"
                    className={styles.checkBtn}
                    onClick={() => toggleInaraTask(task.id)}
                    aria-pressed={task.completed}
                  >
                    <span className={`${styles.checkbox} ${task.completed ? styles.checkboxDone : ''}`}>
                      {task.completed ? <Check size={14} strokeWidth={2.5} aria-hidden="true" /> : null}
                    </span>
                    <span className={styles.copy}>
                      <span className={`${styles.title} ${task.completed ? styles.titleDone : ''}`}>
                        {task.title}
                      </span>
                      <span className={styles.meta}>
                        {task.assignee} · {task.recurrence} ·{' '}
                        <span className={isOverdue ? styles.overdue : ''}>
                          {task.dueDate === logicalToday
                            ? 'Hoje'
                            : formatShortDate(task.dueDate)}
                          {isOverdue ? ' (atrasada)' : ''}
                        </span>
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={styles.deleteBtn}
                    onClick={() => deleteInaraTask(task.id)}
                    aria-label={`Remover ${task.title}`}
                  >
                    <Trash2 size={16} strokeWidth={1.75} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <SectionHeader title="Prévia do aviso (Telegram)" />
        <Card>
          <div className={styles.previewCard}>
            <pre className={styles.previewBox}>{telegramPreview}</pre>
            {feedback ? <p className={styles.feedback}>{feedback}</p> : null}
            <div className={styles.actions2}>
              <Button variant="primary" size="sm" onClick={handleSimulateTelegram}>
                <Send size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Simular envio</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={handleCopyPreview}>
                <Copy size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Copiar</span>
              </Button>
            </div>
          </div>
        </Card>

        <Card compact>
          <div className={styles.residentLinkCard}>
            <div className={styles.residentCopy}>
              <span className={styles.residentTitle}>Visão Morador (/inara/morador)</span>
              <span className={styles.residentDesc}>
                Layout isolado sem menu do Hub, streak ou acesso a outros módulos.
              </span>
            </div>
            <Link href="/inara/morador">
              <Button size="sm">
                <UserRound size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Abrir</span>
              </Button>
            </Link>
          </div>
        </Card>
      </div>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Nova tarefa da casa">
        <form onSubmit={handleCreate} className={styles.form}>
          <Input
            id="inara-title"
            label="Descrição"
            placeholder="Ex.: Comprar saco de lixo"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <div className={styles.row2}>
            <Select
              id="inara-recurrence"
              label="Recorrência"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as InaraRecurrence)}
            >
              <option value="Diária">Diária</option>
              <option value="Semanal">Semanal</option>
              <option value="Quinzenal">Quinzenal</option>
              <option value="Pontual">Pontual</option>
            </Select>
            <Select
              id="inara-assignee"
              label="Responsável"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value as InaraAssignee)}
            >
              <option value="Você">Você</option>
              <option value="Morador">Morador</option>
            </Select>
          </div>
          <Input
            id="inara-due"
            type="date"
            label="Data"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <Button type="submit" variant="primary" fullWidth>
            Criar tarefa
          </Button>
        </form>
      </Sheet>
    </ModuleGuard>
  );
}
