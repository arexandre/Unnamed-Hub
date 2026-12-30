'use client';

import React, { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { formatShortDate } from '@/core/time';
import { EmptyState } from '@/components/ui/EmptyState';
import styles from './Inara.module.scss';

type ResidentFilter = 'pending' | 'done';

/**
 * Intentionally restricted resident view.
 * No streak, no other modules, no delete/create permissions, no Hub links.
 */
export function InaraResidentView() {
  const { state, logicalToday, toggleInaraTask } = useHub();
  const [filter, setFilter] = useState<ResidentFilter>('pending');

  const tasks = useMemo(() => {
    return state.inaraTasks.filter((t) =>
      filter === 'pending' ? !t.completed : t.completed
    );
  }, [state.inaraTasks, filter]);

  return (
    <div className={styles.residentWrap}>
      <div className={styles.residentFilterRow} role="tablist" aria-label="Filtrar tarefas">
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'pending'}
          className={`${styles.residentSegBtn} ${filter === 'pending' ? styles.residentSegActive : ''}`}
          onClick={() => setFilter('pending')}
        >
          Pendentes ({state.inaraTasks.filter((t) => !t.completed).length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'done'}
          className={`${styles.residentSegBtn} ${filter === 'done' ? styles.residentSegActive : ''}`}
          onClick={() => setFilter('done')}
        >
          Concluídas ({state.inaraTasks.filter((t) => t.completed).length})
        </button>
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          title={filter === 'pending' ? 'Tudo certo por aqui' : 'Nenhuma tarefa concluída'}
          description={
            filter === 'pending'
              ? 'Não há tarefas pendentes no momento.'
              : 'As tarefas marcadas como feitas aparecem aqui.'
          }
        />
      ) : (
        <div className={styles.list}>
          {tasks.map((task) => {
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
                        {task.dueDate === logicalToday ? 'Hoje' : formatShortDate(task.dueDate)}
                      </span>
                    </span>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
