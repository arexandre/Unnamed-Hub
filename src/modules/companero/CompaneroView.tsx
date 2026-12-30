'use client';

import React, { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { formatShortDate, formatTimePtBr } from '@/core/time';
import type { MealEntry, MealLabel, SatietyLevel } from '@/core/types';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Textarea } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Slider } from '@/components/ui/Slider';
import { getSatietyLabel, getWeeklyMealSummary, MEAL_LABELS, SATIETY_OPTIONS } from './logic';
import styles from './Companero.module.scss';

export function CompaneroView() {
  const { state, logicalToday, streak, addMeal, deleteMeal } = useHub();
  const [mealLabel, setMealLabel] = useState<MealLabel>('Almoço');
  const [satiety, setSatiety] = useState<SatietyLevel>(2);
  const [note, setNote] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const weekly = useMemo(
    () => getWeeklyMealSummary(state.meals, logicalToday),
    [state.meals, logicalToday]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, MealEntry[]>();
    for (const meal of state.meals) {
      const list = map.get(meal.logicalDate);
      if (list) list.push(meal);
      else map.set(meal.logicalDate, [meal]);
    }
    return Array.from(map.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [state.meals]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    addMeal({ mealLabel, satiety, note });
    setNote('');
    setSavedMsg(`${mealLabel} registrada (${satiety} · ${getSatietyLabel(satiety)}).`);
    window.setTimeout(() => setSavedMsg(''), 2500);
  }

  return (
    <ModuleGuard moduleId="companero">
      <PageHeader
        title="Compañero Lite"
        subtitle={`Hoje: ${streak.todayByModule.companero}/${state.settings.moduleWeights.companero} pt (teto diário)`}
        backHref="/"
      />

      <div className={styles.page}>
        <Card>
          <form onSubmit={handleSubmit} className={styles.sectionCard}>
            <div>
              <span className={styles.fieldLabel}>Refeição</span>
              <div className={styles.chipGroup}>
                {MEAL_LABELS.map((label) => (
                  <button
                    key={label}
                    type="button"
                    className={`${styles.chip} ${mealLabel === label ? styles.chipActive : ''}`}
                    onClick={() => setMealLabel(label)}
                    aria-pressed={mealLabel === label}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <Slider
              id="companero-satiety"
              label="Saciedade"
              min={1}
              max={4}
              value={satiety}
              onChange={(v) => setSatiety(v as SatietyLevel)}
              options={SATIETY_OPTIONS}
            />

            <Textarea
              id="companero-note"
              label="Nota opcional"
              placeholder="Como se sentiu após a refeição?"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />

            {savedMsg ? <p className={styles.feedback}>{savedMsg}</p> : null}

            <Button type="submit" variant="primary" fullWidth>
              Registrar refeição
            </Button>
          </form>
        </Card>

        <Card>
          <div className={styles.sectionCard}>
            <div className={styles.summaryHeader}>
              <div>
                <h2 className={styles.fieldLabel} style={{ marginBottom: 0 }}>
                  Resumo dos últimos 7 dias
                </h2>
                <p className={styles.summarySub}>Distribuição por nível de saciedade</p>
              </div>
              <span className={styles.summaryTotal}>{weekly.total}</span>
            </div>

            <div className={styles.barList}>
              {SATIETY_OPTIONS.map((opt) => {
                const count = weekly.counts[opt.value];
                const widthPct = Math.round((count / weekly.maxCount) * 100);
                return (
                  <div key={opt.value} className={styles.barRow}>
                    <span>
                      {opt.value} · {opt.label}
                    </span>
                    <div className={styles.barTrack}>
                      <div className={styles.barFill} style={{ width: `${widthPct}%` }} />
                    </div>
                    <span className={styles.barCount}>{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>

        <SectionHeader title="Histórico recente" />

        {grouped.length === 0 ? (
          <EmptyState
            title="Sem registros ainda"
            description="Registre sua primeira refeição acima para acompanhar sua percepção de saciedade."
          />
        ) : (
          <div className={styles.historyGroups}>
            {grouped.map(([date, entries]) => (
              <div key={date}>
                <p className={styles.groupLabel}>
                  {date === logicalToday ? 'Hoje' : formatShortDate(date)} · {entries.length}{' '}
                  registro(s)
                </p>
                <div className={styles.entryList}>
                  {entries.map((meal) => (
                    <div key={meal.id} className={styles.entryRow}>
                      <div className={styles.entryCopy}>
                        <span className={styles.entryTitle}>{meal.mealLabel}</span>
                        <span className={styles.entryMeta}>
                          Saciedade {meal.satiety}/4 ({getSatietyLabel(meal.satiety)}) ·{' '}
                          {formatTimePtBr(meal.createdAt)}
                        </span>
                        {meal.note ? <p className={styles.entryNote}>{meal.note}</p> : null}
                      </div>
                      <button
                        type="button"
                        className={styles.deleteBtn}
                        onClick={() => deleteMeal(meal.id)}
                        aria-label={`Remover ${meal.mealLabel}`}
                      >
                        <Trash2 size={16} strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModuleGuard>
  );
}
