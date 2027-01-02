'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Dumbbell, Pill, Trash2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  buildSparklinePoints,
  WORKOUT_SLOTS,
  WORKOUT_SPLITS,
  type WorkoutSlotKey,
} from '@/core/sprint2/academia';
import type { AcademiaApiResponse } from '@/core/sprint2/types';
import { formatShortDate } from '@/core/time';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Textarea } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Academia.module.scss';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';

function slotLabel(slot: WorkoutSlotKey): string {
  return WORKOUT_SLOTS.find((s) => s.key === slot)?.label ?? slot;
}

function formatDelta(val: number | null, suffix: string): string {
  if (val === null) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}${suffix}`;
}

export function AcademiaView() {
  const { dataVersion, notifyDataChanged, refreshProgress, showUndoToast } = useSession();
  const [data, setData] = useState<AcademiaApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'dia' | 'corpo'>('dia');

  // Creatine state
  const [creatineBusy, setCreatineBusy] = useState(false);

  // Workout form state
  const [slot, setSlot] = useState<WorkoutSlotKey>('manha');
  const [splitChoice, setSplitChoice] = useState<string>('Inferiores');
  const [customSplit, setCustomSplit] = useState('');
  const [durationMin, setDurationMin] = useState('');
  const [cardioMin, setCardioMin] = useState('');
  const [notes, setNotes] = useState('');
  const [workoutBusy, setWorkoutBusy] = useState(false);

  // Bioimpedance form state
  const [measuredDate, setMeasuredDate] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [muscleMassKg, setMuscleMassKg] = useState('');
  const [waterPct, setWaterPct] = useState('');
  const [metricNotes, setMetricNotes] = useState('');
  const [metricBusy, setMetricBusy] = useState(false);
  const [chartMetric, setChartMetric] = useState<'weight' | 'fat'>('weight');

  // Exercise catalog autocomplete state
  const [exerciseQuery, setExerciseQuery] = useState('');
  const [exerciseResults, setExerciseResults] = useState<
    Array<{ id: string; name: string; muscleGroup: string; equipment: string }>
  >([]);

  const loadData = useCallback(async () => {
    try {
      setError('');
      const res = await fetch('/api/academia', { cache: 'no-store' });
      const json = (await res.json()) as AcademiaApiResponse & { error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao carregar Academia.');
        return;
      }
      setData(json);
      setMeasuredDate((prev) => prev || json.logicalToday);
    } catch {
      setError('Sem conexão ao carregar Academia.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, dataVersion]);

  const chartSeries = useMemo(() => {
    const metrics = data?.bodyMetrics ?? [];
    const chronological = [...metrics].sort((a, b) =>
      a.measuredDate < b.measuredDate ? -1 : a.measuredDate > b.measuredDate ? 1 : 0
    );
    const filtered =
      chartMetric === 'weight'
        ? chronological.map((m) => ({ date: m.measuredDate, val: m.weightKg }))
        : chronological
            .filter((m) => m.bodyFatPct !== null)
            .map((m) => ({ date: m.measuredDate, val: m.bodyFatPct as number }));
    const values = filtered.map((f) => f.val);
    const spark = buildSparklinePoints(values, 320, 110, 14);
    return { filtered, spark };
  }, [data?.bodyMetrics, chartMetric]);

  async function handleToggleCreatine() {
    if (!data || creatineBusy) return;
    setCreatineBusy(true);
    setError('');
    try {
      if (data.creatineToday.done) {
        const res = await fetch(
          `/api/academia/creatine?date=${encodeURIComponent(data.logicalToday)}`,
          { method: 'DELETE' }
        );
        if (!res.ok) {
          setError('Não foi possível desfazer a creatina.');
          return;
        }
      } else {
        const res = await fetch('/api/academia/creatine', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ businessDate: data.logicalToday }),
        });
        const json = (await res.json()) as {
          ok: boolean;
          eventId?: string;
          clientEventId?: string;
          deduplicated?: boolean;
          error?: string;
        };
        if (!res.ok || !json.ok) {
          setError(json.error ?? 'Erro ao registrar creatina.');
          return;
        }
        if (json.clientEventId || json.eventId) {
          showUndoToast({
            clientEventId: json.clientEventId ?? json.eventId!,
            label: json.deduplicated ? 'Creatina já registrada hoje' : 'Creatina registrada',
            moduleId: 'academia',
            queued: false,
          });
        }
      }
      await loadData();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setError('Sem conexão ao atualizar creatina.');
    } finally {
      setCreatineBusy(false);
    }
  }

  async function handleAddWorkout(e: React.FormEvent) {
    e.preventDefault();
    if (!data || workoutBusy) return;
    const label = customSplit.trim() || splitChoice;
    if (!label) {
      setError('Escolha ou informe o foco do treino.');
      return;
    }
    setWorkoutBusy(true);
    setError('');
    try {
      const res = await fetch('/api/academia/workouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessDate: data.logicalToday,
          sessionSlot: slot,
          splitLabel: label,
          durationMin: durationMin ? Number(durationMin) : null,
          cardioMin: cardioMin ? Number(cardioMin) : null,
          notes,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        clientEventId?: string;
        eventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao registrar treino.');
        return;
      }
      setCustomSplit('');
      setDurationMin('');
      setCardioMin('');
      setNotes('');
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: `Treino: ${label}`,
          moduleId: 'academia',
          queued: false,
        });
      }
      await loadData();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setError('Sem conexão ao registrar treino.');
    } finally {
      setWorkoutBusy(false);
    }
  }

  async function handleDeleteWorkout(id: string) {
    try {
      const res = await fetch(`/api/academia/workouts/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await loadData();
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      setError('Erro ao remover treino.');
    }
  }

  async function handleAddMetric(e: React.FormEvent) {
    e.preventDefault();
    if (!weightKg.trim() || metricBusy) return;
    setMetricBusy(true);
    setError('');
    try {
      const res = await fetch('/api/academia/metrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          measuredDate: measuredDate || data?.logicalToday,
          weightKg,
          bodyFatPct: bodyFatPct || null,
          muscleMassKg: muscleMassKg || null,
          waterPct: waterPct || null,
          notes: metricNotes,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao salvar medição.');
        return;
      }
      setWeightKg('');
      setBodyFatPct('');
      setMuscleMassKg('');
      setWaterPct('');
      setMetricNotes('');
      await loadData();
    } catch {
      setError('Sem conexão ao salvar medição.');
    } finally {
      setMetricBusy(false);
    }
  }

  async function handleDeleteMetric(id: string) {
    try {
      const res = await fetch(`/api/academia/metrics/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await loadData();
      }
    } catch {
      setError('Erro ao remover medição.');
    }
  }

  const cmp = data?.bioComparison;

  return (
    <ModuleGuard moduleId="academia">
      <PageHeader
        title="Academia"
        subtitle={
          data
            ? `Hoje: ${data.todayCount} sessão(ões) · Semana: ${data.weeklyCount}`
            : 'Treinos, creatina e bioimpedância'
        }
        backHref="/"
        right={
          <Link href="/ajustes/regras?tab=academia">
            <Button size="sm" variant="ghost">Regras</Button>
          </Link>
        }
      />

      <div className={styles.page}>
        <div className={styles.tabs} role="tablist" aria-label="Seções de Academia">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'dia'}
            className={`${styles.tabBtn} ${tab === 'dia' ? styles.tabActive : ''}`}
            onClick={() => setTab('dia')}
          >
            Painel do Dia
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'corpo'}
            className={`${styles.tabBtn} ${tab === 'corpo' ? styles.tabActive : ''}`}
            onClick={() => setTab('corpo')}
          >
            Corpo & Bioimpedância
          </button>
        </div>

        {error ? <p className={styles.errorText}>{error}</p> : null}

        {loading && !data ? (
          <HubLoadingScreen variant="panel" label="Carregando Academia..." onRetry={() => void loadData()} />
        ) : tab === 'dia' ? (
          <div className={styles.grid}>
            <div className={styles.column}>
              <Card compact>
                <div className={styles.creatineCard}>
                  <div className={styles.creatineLeft}>
                    <span
                      className={`${styles.creatineIcon} ${
                        data?.creatineToday.done ? styles.creatineIconDone : ''
                      }`}
                    >
                      {data?.creatineToday.done ? (
                        <Check size={18} strokeWidth={2.25} aria-hidden="true" />
                      ) : (
                        <Pill size={18} strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </span>
                    <div>
                      <p className={styles.title}>Creatina de hoje</p>
                      <p className={styles.meta}>
                        {data?.creatineToday.done
                          ? 'Concluída (anti-duplicidade ativa)'
                          : '1 toque para registrar no dia operacional'}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={data?.creatineToday.done ? 'secondary' : 'primary'}
                    onClick={() => void handleToggleCreatine()}
                    disabled={creatineBusy}
                  >
                    {data?.creatineToday.done ? 'Desfazer' : 'Registrar'}
                  </Button>
                </div>
              </Card>

              <Card>
                <form onSubmit={(e) => void handleAddWorkout(e)} className={styles.sectionCard}>
                  <div className={styles.formHeader}>
                    <h2 className={styles.cardHeading}>
                      <Dumbbell size={16} strokeWidth={1.75} aria-hidden="true" />
                      Registrar treino
                    </h2>
                    <span className={styles.statsMeta}>Múltiplas sessões/dia</span>
                  </div>

                  <div>
                    <span className={styles.fieldLabel}>Turno / Sessão</span>
                    <div className={styles.slotGrid}>
                      {WORKOUT_SLOTS.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          className={`${styles.chip} ${slot === item.key ? styles.chipActive : ''}`}
                          onClick={() => setSlot(item.key)}
                          aria-pressed={slot === item.key}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className={styles.fieldLabel}>Foco do treino</span>
                    <div className={styles.chipGroup}>
                      {WORKOUT_SPLITS.map((item) => (
                        <button
                          key={item}
                          type="button"
                          className={`${styles.chip} ${
                            !customSplit && splitChoice === item ? styles.chipActive : ''
                          }`}
                          onClick={() => {
                            setSplitChoice(item);
                            setCustomSplit('');
                          }}
                          aria-pressed={!customSplit && splitChoice === item}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  </div>

                  <Input
                    id="academia-custom-split"
                    label="Ou foco customizado (opcional)"
                    placeholder="Ex.: Superiores + Cardio"
                    value={customSplit}
                    onChange={(e) => setCustomSplit(e.target.value)}
                  />

                  <div>
                    <Input
                      id="academia-exercise-search"
                      label="Catálogo de exercícios (opcional — toque para incluir nas notas)"
                      placeholder="Buscar exercício (ex.: agachamento, supino, puxada)..."
                      value={exerciseQuery}
                      onChange={(e) => {
                        const val = e.target.value;
                        setExerciseQuery(val);
                        if (!val.trim()) {
                          setExerciseResults([]);
                          return;
                        }
                        void fetch(`/api/catalogs/exercises?q=${encodeURIComponent(val.trim())}`)
                          .then((r) => r.json())
                          .then((j: { ok?: boolean; items?: Array<{ id: string; name: string; muscleGroup: string; equipment: string }> }) => {
                            if (j.ok && Array.isArray(j.items)) {
                              setExerciseResults(j.items.slice(0, 8));
                            }
                          })
                          .catch(() => {});
                      }}
                    />
                    {exerciseResults.length > 0 ? (
                      <div className={styles.chipGroup} style={{ marginTop: 8 }}>
                        {exerciseResults.map((ex) => (
                          <button
                            key={ex.id}
                            type="button"
                            className={styles.chip}
                            onClick={() => {
                              setNotes((prev) =>
                                prev.trim() ? `${prev.trim()}\n• ${ex.name}` : `• ${ex.name}`
                              );
                            }}
                          >
                            + {ex.name}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className={styles.row2}>
                    <Input
                      id="academia-duration"
                      type="number"
                      min={1}
                      max={360}
                      label="Duração (min)"
                      placeholder="Ex.: 50"
                      value={durationMin}
                      onChange={(e) => setDurationMin(e.target.value)}
                    />
                    <Input
                      id="academia-cardio"
                      type="number"
                      min={0}
                      max={240}
                      label="Cardio (min)"
                      placeholder="Ex.: 20"
                      value={cardioMin}
                      onChange={(e) => setCardioMin(e.target.value)}
                    />
                  </div>

                  <Textarea
                    id="academia-notes"
                    label="Observação (opcional)"
                    placeholder="Cargas, sensação ou detalhes da sessão"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />

                  <Button type="submit" variant="primary" fullWidth disabled={workoutBusy}>
                    {workoutBusy ? 'Salvando...' : 'Salvar sessão'}
                  </Button>
                </form>
              </Card>
            </div>

            <div className={styles.column}>
              <Card compact>
                <div className={styles.statsRow}>
                  <div>
                    <p className={styles.statsMeta}>Sessões nos últimos 7 dias</p>
                    <p className={styles.statsValue}>{data?.weeklyCount ?? 0}</p>
                  </div>
                  <div>
                    <p className={styles.statsMeta}>Hoje</p>
                    <p className={styles.statsValue}>{data?.todayCount ?? 0}</p>
                  </div>
                </div>
              </Card>

              <SectionHeader title="Histórico recente" />
              {!data || data.workouts.length === 0 ? (
                <EmptyState
                  title="Sem treinos registrados"
                  description="Registre sua primeira sessão ao lado. Você pode adicionar mais de uma no mesmo dia."
                />
              ) : (
                <div className={styles.list}>
                  {data.workouts.map((wk) => (
                    <div key={wk.id} className={styles.row}>
                      <div className={styles.copy}>
                        <span className={styles.title}>{wk.splitLabel}</span>
                        <span className={styles.meta}>
                          {wk.businessDate === data.logicalToday
                            ? 'Hoje'
                            : formatShortDate(wk.businessDate)}{' '}
                          · {slotLabel(wk.sessionSlot)}
                          {wk.durationMin ? ` · ${wk.durationMin} min` : ''}
                          {wk.cardioMin ? ` · ${wk.cardioMin} min cardio` : ''}
                        </span>
                        {wk.notes ? <p className={styles.note}>{wk.notes}</p> : null}
                      </div>
                      <button
                        type="button"
                        className={styles.deleteBtn}
                        onClick={() => void handleDeleteWorkout(wk.id)}
                        aria-label={`Remover treino ${wk.splitLabel}`}
                        title="Desfazer / excluir"
                      >
                        <Trash2 size={16} strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className={styles.grid}>
            <div className={styles.column}>
              {cmp?.latest ? (
                <Card>
                  <div className={styles.sectionCard}>
                    <div className={styles.formHeader}>
                      <h2 className={styles.cardHeading}>Última medição</h2>
                      <span className={styles.statsMeta}>
                        {formatShortDate(cmp.latest.measuredDate)}
                      </span>
                    </div>

                    <div className={styles.bioGrid}>
                      <div className={styles.bioBox}>
                        <span className={styles.bioLabel}>Peso</span>
                        <span className={styles.bioValue}>
                          {cmp.latest.weightKg.toFixed(1)} kg
                        </span>
                        <span className={styles.bioDelta}>
                          {formatDelta(cmp.weightDeltaKg, ' kg')}
                        </span>
                      </div>

                      <div className={styles.bioBox}>
                        <span className={styles.bioLabel}>Gordura</span>
                        <span className={styles.bioValue}>
                          {cmp.latest.bodyFatPct !== null
                            ? `${cmp.latest.bodyFatPct.toFixed(1)}%`
                            : '—'}
                        </span>
                        <span className={styles.bioDelta}>
                          {formatDelta(cmp.bodyFatDeltaPct, '%')}
                        </span>
                      </div>

                      <div className={styles.bioBox}>
                        <span className={styles.bioLabel}>Massa musc.</span>
                        <span className={styles.bioValue}>
                          {cmp.latest.muscleMassKg !== null
                            ? `${cmp.latest.muscleMassKg.toFixed(1)} kg`
                            : '—'}
                        </span>
                        <span className={styles.bioDelta}>
                          {formatDelta(cmp.muscleMassDeltaKg, ' kg')}
                        </span>
                      </div>

                      <div className={styles.bioBox}>
                        <span className={styles.bioLabel}>Água</span>
                        <span className={styles.bioValue}>
                          {cmp.latest.waterPct !== null
                            ? `${cmp.latest.waterPct.toFixed(1)}%`
                            : '—'}
                        </span>
                        <span className={styles.bioDelta}>
                          {formatDelta(cmp.waterDeltaPct, '%')}
                        </span>
                      </div>
                    </div>

                    {chartSeries.spark.coords.length >= 2 ? (
                      <div className={styles.chartWrap}>
                        <div className={styles.formHeader}>
                          <span className={styles.statsMeta}>Evolução</span>
                          <div className={styles.miniToggle}>
                            <button
                              type="button"
                              className={`${styles.miniBtn} ${
                                chartMetric === 'weight' ? styles.miniBtnActive : ''
                              }`}
                              onClick={() => setChartMetric('weight')}
                            >
                              Peso
                            </button>
                            <button
                              type="button"
                              className={`${styles.miniBtn} ${
                                chartMetric === 'fat' ? styles.miniBtnActive : ''
                              }`}
                              onClick={() => setChartMetric('fat')}
                            >
                              % Gordura
                            </button>
                          </div>
                        </div>

                        <svg
                          viewBox="0 0 320 110"
                          className={styles.sparkSvg}
                          role="img"
                          aria-label="Evolução corporal"
                        >
                          <polyline
                            fill="none"
                            points={chartSeries.spark.points}
                            className={styles.sparkLine}
                          />
                          {chartSeries.spark.coords.map((pt, idx) => (
                            <circle key={idx} cx={pt.x} cy={pt.y} r={3.5} className={styles.sparkDot}>
                              <title>
                                {formatShortDate(chartSeries.filtered[idx]?.date ?? '')}: {pt.value}
                                {chartMetric === 'weight' ? ' kg' : '%'}
                              </title>
                            </circle>
                          ))}
                        </svg>
                        <div className={styles.statsRow}>
                          <span className={styles.statsMeta}>
                            Min: {chartSeries.spark.min.toFixed(1)}
                            {chartMetric === 'weight' ? ' kg' : '%'}
                          </span>
                          <span className={styles.statsMeta}>
                            Máx: {chartSeries.spark.max.toFixed(1)}
                            {chartMetric === 'weight' ? ' kg' : '%'}
                          </span>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </Card>
              ) : null}

              <Card>
                <form onSubmit={(e) => void handleAddMetric(e)} className={styles.sectionCard}>
                  <h2 className={styles.cardHeading}>Nova medição</h2>
                  <div className={styles.row2}>
                    <Input
                      id="bio-date"
                      type="date"
                      label="Data"
                      value={measuredDate}
                      onChange={(e) => setMeasuredDate(e.target.value)}
                    />
                    <Input
                      id="bio-weight"
                      type="number"
                      step="0.1"
                      min={20}
                      max={400}
                      label="Peso (kg)"
                      placeholder="Ex.: 78.5"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.row2}>
                    <Input
                      id="bio-fat"
                      type="number"
                      step="0.1"
                      min={1}
                      max={75}
                      label="% Gordura (opc.)"
                      placeholder="Ex.: 16.4"
                      value={bodyFatPct}
                      onChange={(e) => setBodyFatPct(e.target.value)}
                    />
                    <Input
                      id="bio-muscle"
                      type="number"
                      step="0.1"
                      min={5}
                      max={250}
                      label="Massa musc. kg (opc.)"
                      placeholder="Ex.: 36.2"
                      value={muscleMassKg}
                      onChange={(e) => setMuscleMassKg(e.target.value)}
                    />
                  </div>
                  <Input
                    id="bio-water"
                    type="number"
                    step="0.1"
                    min={20}
                    max={85}
                    label="% Água (opc.)"
                    placeholder="Ex.: 59.0"
                    value={waterPct}
                    onChange={(e) => setWaterPct(e.target.value)}
                  />
                  <Textarea
                    id="bio-notes"
                    label="Nota (opcional)"
                    placeholder="Horário, jejum, balança..."
                    value={metricNotes}
                    onChange={(e) => setMetricNotes(e.target.value)}
                  />
                  <Button type="submit" variant="primary" fullWidth disabled={metricBusy}>
                    {metricBusy ? 'Salvando...' : 'Registrar medição'}
                  </Button>
                </form>
              </Card>
            </div>

            <div className={styles.column}>
              <SectionHeader title="Histórico de medições" />
              {!data || data.bodyMetrics.length === 0 ? (
                <EmptyState
                  title="Sem medições ainda"
                  description="Registre seu peso e bioimpedância para acompanhar a evolução ao longo do tempo."
                />
              ) : (
                <div className={styles.list}>
                  {data.bodyMetrics.map((m) => (
                    <div key={m.id} className={styles.row}>
                      <div className={styles.copy}>
                        <span className={styles.title}>{m.weightKg.toFixed(1)} kg</span>
                        <span className={styles.meta}>
                          {formatShortDate(m.measuredDate)}
                          {m.bodyFatPct !== null ? ` · ${m.bodyFatPct.toFixed(1)}% gord.` : ''}
                          {m.muscleMassKg !== null ? ` · ${m.muscleMassKg.toFixed(1)} kg músc.` : ''}
                          {m.waterPct !== null ? ` · ${m.waterPct.toFixed(1)}% água` : ''}
                        </span>
                        {m.notes ? <p className={styles.note}>{m.notes}</p> : null}
                      </div>
                      <button
                        type="button"
                        className={styles.deleteBtn}
                        onClick={() => void handleDeleteMetric(m.id)}
                        aria-label="Remover medição"
                      >
                        <Trash2 size={16} strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </ModuleGuard>
  );
}
