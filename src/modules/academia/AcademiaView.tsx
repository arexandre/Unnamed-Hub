'use client';

import React, { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { formatShortDate } from '@/core/time';
import type { EnergyLevel, WorkoutTurn, WorkoutType } from '@/core/types';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Textarea } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ENERGY_LEVELS, getWeeklyWorkoutCount, WORKOUT_TURNS, WORKOUT_TYPES } from './logic';
import styles from './Academia.module.scss';

export function AcademiaView() {
  const { state, logicalToday, streak, addWorkout, deleteWorkout } = useHub();
  const [type, setType] = useState<WorkoutType>('Superiores');
  const [turn, setTurn] = useState<WorkoutTurn>('Manhã');
  const [duration, setDuration] = useState('');
  const [energy, setEnergy] = useState<EnergyLevel>('Normal');
  const [note, setNote] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const weeklyCount = useMemo(
    () => getWeeklyWorkoutCount(state.workouts, logicalToday),
    [state.workouts, logicalToday]
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsedDuration = duration.trim() ? Math.max(1, Number(duration)) : undefined;
    addWorkout({
      type,
      turn,
      durationMinutes: Number.isFinite(parsedDuration) ? parsedDuration : undefined,
      energy,
      note,
    });
    setDuration('');
    setNote('');
    setSavedMsg(`Check-in salvo: ${type} (${turn}).`);
    window.setTimeout(() => setSavedMsg(''), 2500);
  }

  return (
    <ModuleGuard moduleId="academia">
      <PageHeader
        title="Academia Lite"
        subtitle={`Hoje: ${streak.todayByModule.academia}/${state.settings.moduleWeights.academia} pts`}
        backHref="/"
      />

      <div className={styles.page}>
        <Card compact>
          <div className={styles.statsRow}>
            <div>
              <p className={styles.statsMeta}>Últimos 7 dias</p>
              <p className={styles.statsValue}>{weeklyCount} check-in(s)</p>
            </div>
            <span className={styles.statsMeta}>Peso diário: {state.settings.moduleWeights.academia} pts</span>
          </div>
        </Card>

        <Card>
          <form onSubmit={handleSubmit} className={styles.sectionCard}>
            <div>
              <span className={styles.fieldLabel}>Treino ou descanso</span>
              <div className={styles.chipGroup}>
                {WORKOUT_TYPES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`${styles.chip} ${type === item ? styles.chipActive : ''}`}
                    onClick={() => setType(item)}
                    aria-pressed={type === item}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className={styles.fieldLabel}>Turno</span>
              <div className={styles.turnGrid}>
                {WORKOUT_TURNS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`${styles.chip} ${turn === item ? styles.chipActive : ''}`}
                    onClick={() => setTurn(item)}
                    aria-pressed={turn === item}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <Input
              id="academia-duration"
              type="number"
              min={1}
              max={300}
              label="Duração em minutos (opcional)"
              placeholder="Ex.: 45"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />

            <div>
              <span className={styles.fieldLabel}>Energia (opcional)</span>
              <div className={styles.turnGrid}>
                {ENERGY_LEVELS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`${styles.chip} ${energy === item ? styles.chipActive : ''}`}
                    onClick={() => setEnergy(item)}
                    aria-pressed={energy === item}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <Textarea
              id="academia-note"
              label="Nota curta (opcional)"
              placeholder="Algo relevante sobre o treino de hoje"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />

            {savedMsg ? <p className={styles.feedback}>{savedMsg}</p> : null}

            <Button type="submit" variant="primary" fullWidth>
              Fazer check-in
            </Button>
          </form>
        </Card>

        <SectionHeader title="Histórico recente" />

        {state.workouts.length === 0 ? (
          <EmptyState
            title="Sem check-ins ainda"
            description="Registre seu primeiro treino ou descanso planejado acima."
          />
        ) : (
          <div className={styles.list}>
            {state.workouts.map((wk) => (
              <div key={wk.id} className={styles.row}>
                <div className={styles.copy}>
                  <span className={styles.title}>{wk.type}</span>
                  <span className={styles.meta}>
                    {wk.logicalDate === logicalToday ? 'Hoje' : formatShortDate(wk.logicalDate)} ·{' '}
                    {wk.turn}
                    {wk.durationMinutes ? ` · ${wk.durationMinutes} min` : ''}
                    {wk.energy ? ` · Energia ${wk.energy.toLowerCase()}` : ''}
                  </span>
                  {wk.note ? <p className={styles.note}>{wk.note}</p> : null}
                </div>
                <button
                  type="button"
                  className={styles.deleteBtn}
                  onClick={() => deleteWorkout(wk.id)}
                  aria-label={`Remover ${wk.type}`}
                >
                  <Trash2 size={16} strokeWidth={1.75} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModuleGuard>
  );
}
