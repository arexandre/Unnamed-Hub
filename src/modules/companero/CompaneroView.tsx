'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Droplets, Plus, Search, Settings2, Star, Trash2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  computeNutritionForGrams,
  computeNutritionForServings,
} from '@/core/catalogs/nutritionCalc';
import {
  getMealSlotLabel,
  MEAL_SLOTS,
  type MealSlotKey,
} from '@/core/sprint2/companero';
import type { CompaneroApiResponse, D1NutritionPreset } from '@/core/sprint2/types';
import { formatTimePtBr } from '@/core/time';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Sheet } from '@/components/ui/Sheet';
import styles from './Companero.module.scss';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';

export function CompaneroView() {
  const { dataVersion, notifyDataChanged, refreshProgress, showUndoToast } = useSession();
  const [data, setData] = useState<CompaneroApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Meal form state
  const [mealSlot, setMealSlot] = useState<MealSlotKey>('almoco');
  const [title, setTitle] = useState('');
  const [kcal, setKcal] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [savePreset, setSavePreset] = useState(false);
  const [mealBusy, setMealBusy] = useState(false);

  // Water state
  const [customWaterMl, setCustomWaterMl] = useState('');
  const [waterBusy, setWaterBusy] = useState(false);

  // Targets sheet state
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [tKcalBase, setTKcalBase] = useState('2000');
  const [tBonus, setTBonus] = useState('300');
  const [tProtein, setTProtein] = useState('140');
  const [tWater, setTWater] = useState('2500');
  const [targetsBusy, setTargetsBusy] = useState(false);

  // Food catalog search state
  const [foodQuery, setFoodQuery] = useState('');
  const [foodResults, setFoodResults] = useState<
    Array<{
      id: string;
      source: 'taco_br' | 'open_food_facts' | 'custom';
      barcode: string | null;
      name: string;
      brand: string;
      category: string;
      kcalPer100g: number;
      proteinGPer100g: number;
      carbsGPer100g: number;
      fatGPer100g: number;
      fiberGPer100g: number;
      sodiumMgPer100g: number;
      servingLabel: string;
      servingGrams: number;
    }>
  >([]);
  const [foodSearching, setFoodSearching] = useState(false);
  const [selectedFood, setSelectedFood] = useState<{
    id: string;
    source: 'taco_br' | 'open_food_facts' | 'custom';
    barcode: string | null;
    name: string;
    brand: string;
    kcalPer100g: number;
    proteinGPer100g: number;
    carbsGPer100g: number;
    fatGPer100g: number;
    fiberGPer100g: number;
    sodiumMgPer100g: number;
    servingLabel: string;
    servingGrams: number;
  } | null>(null);
  const [portionMode, setPortionMode] = useState<'grams' | 'servings'>('servings');
  const [portionAmount, setPortionAmount] = useState('1');

  const loadData = useCallback(async () => {
    try {
      setError('');
      const res = await fetch('/api/companero', { cache: 'no-store' });
      const json = (await res.json()) as CompaneroApiResponse & { error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao carregar Compañero.');
        return;
      }
      setData(json);
    } catch {
      setError('Sem conexão ao carregar Compañero.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, dataVersion]);

  function openTargetsSheet() {
    if (data?.targets) {
      setTKcalBase(String(data.targets.dailyKcalBase));
      setTBonus(String(data.targets.bonusKcalReserve));
      setTProtein(String(data.targets.proteinGTarget));
      setTWater(String(data.targets.waterMlTarget));
    }
    setTargetsOpen(true);
  }

  async function handleSaveTargets(e: React.FormEvent) {
    e.preventDefault();
    setTargetsBusy(true);
    setError('');
    try {
      const res = await fetch('/api/companero/targets', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dailyKcalBase: Number(tKcalBase),
          bonusKcalReserve: Number(tBonus),
          proteinGTarget: Number(tProtein),
          waterMlTarget: Number(tWater),
        }),
      });
      if (!res.ok) {
        setError('Erro ao atualizar metas do Compañero.');
        return;
      }
      setTargetsOpen(false);
      await loadData();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setError('Sem conexão ao salvar metas.');
    } finally {
      setTargetsBusy(false);
    }
  }

  async function handleAddWater(amountMl: number) {
    if (!data || waterBusy || amountMl <= 0) return;
    setWaterBusy(true);
    setError('');
    try {
      const res = await fetch('/api/companero/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logType: 'water',
          waterMl: amountMl,
          businessDate: data.businessDate,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        clientEventId?: string;
        eventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao registrar água.');
        return;
      }
      setCustomWaterMl('');
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: `+${amountMl} ml água`,
          moduleId: 'companero',
          queued: false,
        });
      }
      await loadData();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setError('Sem conexão ao registrar água.');
    } finally {
      setWaterBusy(false);
    }
  }

  async function handleAddMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!data || !title.trim() || mealBusy) return;
    setMealBusy(true);
    setError('');
    try {
      const res = await fetch('/api/companero/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logType: 'meal',
          mealSlot,
          title: title.trim(),
          kcal: Number(kcal) || 0,
          proteinG: Number(proteinG.replace(',', '.')) || 0,
          savePreset,
          businessDate: data.businessDate,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        clientEventId?: string;
        eventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao registrar refeição.');
        return;
      }
      const savedTitle = title.trim();
      setTitle('');
      setKcal('');
      setProteinG('');
      setSavePreset(false);
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: savedTitle,
          moduleId: 'companero',
          queued: false,
        });
      }
      await loadData();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setError('Sem conexão ao registrar refeição.');
    } finally {
      setMealBusy(false);
    }
  }

  async function handleRelaunchPreset(preset: D1NutritionPreset) {
    if (!data || mealBusy) return;
    setMealBusy(true);
    setError('');
    try {
      const res = await fetch('/api/companero/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logType: 'meal',
          presetId: preset.id,
          businessDate: data.businessDate,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        clientEventId?: string;
        eventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao relançar favorito.');
        return;
      }
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: preset.title,
          moduleId: 'companero',
          queued: false,
        });
      }
      await loadData();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setError('Sem conexão ao relançar favorito.');
    } finally {
      setMealBusy(false);
    }
  }

  async function handleDeletePreset(id: string) {
    try {
      const res = await fetch(`/api/companero/presets/${id}`, { method: 'DELETE' });
      if (res.ok) await loadData();
    } catch {
      setError('Erro ao remover favorito.');
    }
  }

  async function handleDeleteLog(id: string) {
    try {
      const res = await fetch(`/api/companero/logs/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await loadData();
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      setError('Erro ao remover registro.');
    }
  }

  const s = data?.summary;

  return (
    <ModuleGuard moduleId="companero">
      <PageHeader
        title="Compañero"
        subtitle="Calorias em camadas, proteína e hidratação"
        backHref="/"
        right={
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Link href="/ajustes/regras?tab=companero">
              <Button size="sm" variant="ghost">Regras</Button>
            </Link>
            <Button size="sm" onClick={openTargetsSheet}>
              <Settings2 size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Metas</span>
            </Button>
          </div>
        }
      />

      <div className={styles.page}>
        {error ? <p className={styles.errorText}>{error}</p> : null}

        {loading && !data ? (
          <HubLoadingScreen variant="panel" label="Carregando Compañero..." onRetry={() => void loadData()} />
        ) : s ? (
          <div className={styles.grid}>
            <div className={styles.column}>
              <Card>
                <div className={styles.sectionCard}>
                  <div className={styles.metricTop}>
                    <div>
                      <p className={styles.fieldLabelNoMargin}>Calorias de hoje</p>
                      <p className={styles.bigNumber}>
                        {s.totalKcal}{' '}
                        <span className={styles.denom}>/ {s.baseTarget} kcal base</span>
                      </p>
                    </div>
                    <span
                      className={`${styles.zonePill} ${
                        s.kcalZone === 'bonus' ? styles.zoneBonus : ''
                      }`}
                    >
                      {s.kcalZone === 'base'
                        ? `Restam ${s.baseRemainingKcal}`
                        : s.kcalZone === 'bonus'
                        ? `Reserva: ${s.bonusUsedKcal}/${s.bonusTarget}`
                        : `Reserva cheia`}
                    </span>
                  </div>

                  <div className={styles.layerBarWrap}>
                    <div className={styles.layerLabelRow}>
                      <span>Faixa base</span>
                      <span className={styles.tabular}>{s.basePct}%</span>
                    </div>
                    <ProgressBar
                      value={s.baseUsedKcal}
                      max={s.baseTarget}
                      thin
                      label="Calorias na faixa base"
                    />
                  </div>

                  {s.bonusTarget > 0 ? (
                    <div className={styles.layerBarWrap}>
                      <div className={styles.layerLabelRow}>
                        <span>Reserva bônus (+{s.bonusTarget} kcal)</span>
                        <span className={styles.tabular}>
                          {s.bonusUsedKcal} / {s.bonusTarget} kcal
                        </span>
                      </div>
                      <div className={styles.bonusTrack}>
                        <div
                          className={styles.bonusFill}
                          style={{ width: `${s.bonusPct}%` }}
                        />
                      </div>
                      {s.overCeilingKcal > 0 ? (
                        <p className={styles.gentleNote}>
                          +{s.overCeilingKcal} kcal acima da reserva hoje — tudo bem, o foco é a consistência semanal.
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <hr className={styles.divider} />

                  <div className={styles.layerBarWrap}>
                    <div className={styles.layerLabelRow}>
                      <span>Proteína</span>
                      <span className={styles.tabular}>
                        {s.totalProteinG}g / {s.proteinTarget}g ({s.proteinPct}%)
                      </span>
                    </div>
                    <ProgressBar
                      value={s.totalProteinG}
                      max={s.proteinTarget}
                      thin
                      label="Proteína do dia"
                    />
                  </div>
                </div>
              </Card>

              <Card>
                <div className={styles.sectionCard}>
                  <div className={styles.metricTop}>
                    <div>
                      <p className={styles.fieldLabelNoMargin}>Hidratação</p>
                      <p className={styles.bigNumber}>
                        {s.totalWaterMl}{' '}
                        <span className={styles.denom}>/ {s.waterTarget} ml</span>
                      </p>
                    </div>
                    <Droplets size={18} strokeWidth={1.75} className={styles.waterIcon} aria-hidden="true" />
                  </div>

                  <ProgressBar
                    value={s.totalWaterMl}
                    max={s.waterTarget}
                    thin
                    label="Hidratação do dia"
                  />

                  <div className={styles.waterActions}>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => void handleAddWater(250)}
                      disabled={waterBusy}
                    >
                      +250 ml
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleAddWater(500)}
                      disabled={waterBusy}
                    >
                      +500 ml
                    </Button>
                    <form
                      className={styles.customWaterForm}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const ml = Math.round(Number(customWaterMl));
                        if (Number.isFinite(ml) && ml > 0) void handleAddWater(ml);
                      }}
                    >
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        placeholder="ml"
                        aria-label="Volume customizado em ml"
                        className={styles.waterInput}
                        value={customWaterMl}
                        onChange={(e) => setCustomWaterMl(e.target.value)}
                      />
                      <Button size="sm" type="submit" disabled={waterBusy || !customWaterMl}>
                        <Plus size={14} strokeWidth={2} aria-hidden="true" />
                      </Button>
                    </form>
                  </div>
                </div>
              </Card>

              <Card>
                <form onSubmit={(e) => void handleAddMeal(e)} className={styles.sectionCard}>
                  <h2 className={styles.cardHeading}>Registrar refeição</h2>
                  <div className={styles.chipGroup}>
                    {MEAL_SLOTS.map((slot) => (
                      <button
                        key={slot.key}
                        type="button"
                        className={`${styles.chip} ${mealSlot === slot.key ? styles.chipActive : ''}`}
                        onClick={() => setMealSlot(slot.key)}
                        aria-pressed={mealSlot === slot.key}
                      >
                        {slot.label}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10, borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)' }}>
                    <span className={styles.fieldLabelNoMargin}>
                      Tabela Nutricional (TACO / Embalados)
                    </span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        placeholder="Buscar alimento ou cód. barras (ex.: frango, arroz, 789...)"
                        value={foodQuery}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFoodQuery(val);
                          if (!val.trim()) {
                            setFoodResults([]);
                            return;
                          }
                          void fetch(`/api/catalogs/foods?q=${encodeURIComponent(val.trim())}`)
                            .then((r) => r.json())
                            .then((j: { ok?: boolean; items?: typeof foodResults }) => {
                              if (j.ok && Array.isArray(j.items)) {
                                setFoodResults(j.items);
                              }
                            })
                            .catch(() => {});
                        }}
                        style={{ flex: '1 1 180px', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                      />
                      <Button
                        size="sm"
                        type="button"
                        variant="secondary"
                        disabled={foodSearching || !foodQuery.trim()}
                        onClick={() => {
                          if (!foodQuery.trim()) return;
                          setFoodSearching(true);
                          void fetch(
                            `/api/catalogs/foods?q=${encodeURIComponent(foodQuery.trim())}&includeExternal=1`
                          )
                            .then((r) => r.json())
                            .then((j: { ok?: boolean; items?: typeof foodResults; external?: typeof foodResults }) => {
                              if (j.ok) {
                                setFoodResults([...(j.items ?? []), ...(j.external ?? [])]);
                              }
                            })
                            .finally(() => setFoodSearching(false));
                        }}
                      >
                        <Search size={13} aria-hidden="true" />
                        {foodSearching ? 'Buscando...' : 'Embalado / EAN'}
                      </Button>
                    </div>

                    {foodResults.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 170, overflowY: 'auto' }}>
                        {foodResults.slice(0, 8).map((food) => (
                          <button
                            key={food.id}
                            type="button"
                            onClick={() => {
                              setSelectedFood(food);
                              setPortionMode('servings');
                              setPortionAmount('1');
                              const calc = computeNutritionForServings(food, 1);
                              setTitle(food.brand ? `${food.name} (${food.brand})` : food.name);
                              setKcal(String(calc.kcal));
                              setProteinG(String(calc.proteinG));
                              setFoodResults([]);
                              if (food.source === 'open_food_facts') {
                                void fetch('/api/catalogs/foods', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify(food),
                                }).catch(() => {});
                              }
                            }}
                            style={{ textAlign: 'left', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', fontSize: '0.82rem' }}
                          >
                            <strong>{food.name}</strong>
                            {food.brand ? ` · ${food.brand}` : ''}{' '}
                            <span className={styles.meta}>
                              ({food.source === 'open_food_facts' ? 'OFF' : food.source === 'custom' ? 'Meu' : 'TACO'} · {food.kcalPer100g} kcal/100g · {food.proteinGPer100g}g prot)
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {selectedFood ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 4, borderTop: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                            {selectedFood.name} ({selectedFood.servingLabel})
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedFood(null)}
                            style={{ fontSize: '0.75rem', color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
                          >
                            Limpar
                          </button>
                        </div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <select
                            value={portionMode}
                            onChange={(e) => {
                              const nextMode = e.target.value as 'grams' | 'servings';
                              setPortionMode(nextMode);
                              const amt = nextMode === 'grams' ? selectedFood.servingGrams : 1;
                              setPortionAmount(String(amt));
                              const calc =
                                nextMode === 'grams'
                                  ? computeNutritionForGrams(selectedFood, amt)
                                  : computeNutritionForServings(selectedFood, amt);
                              setKcal(String(calc.kcal));
                              setProteinG(String(calc.proteinG));
                            }}
                            style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.8rem' }}
                          >
                            <option value="servings">Porções ({selectedFood.servingGrams}g)</option>
                            <option value="grams">Gramas (g)</option>
                          </select>
                          <input
                            type="number"
                            step="0.5"
                            min={0.1}
                            value={portionAmount}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPortionAmount(val);
                              const num = Number(val);
                              if (Number.isFinite(num) && num > 0) {
                                const calc =
                                  portionMode === 'grams'
                                    ? computeNutritionForGrams(selectedFood, num)
                                    : computeNutritionForServings(selectedFood, num);
                                setKcal(String(calc.kcal));
                                setProteinG(String(calc.proteinG));
                              }
                            }}
                            style={{ width: 80, padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.8rem' }}
                          />
                          {(() => {
                            const num = Number(portionAmount);
                            if (!Number.isFinite(num) || num <= 0) return null;
                            const calc =
                              portionMode === 'grams'
                                ? computeNutritionForGrams(selectedFood, num)
                                : computeNutritionForServings(selectedFood, num);
                            return (
                              <span className={styles.meta}>
                                Carbo {calc.carbsG}g · Gord {calc.fatG}g · Fibra {calc.fiberG}g
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <Input
                    id="comp-title"
                    label="Nome da refeição"
                    placeholder="Ex.: Ovos mexidos + pão"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />

                  <div className={styles.row2}>
                    <Input
                      id="comp-kcal"
                      type="number"
                      min={0}
                      max={6000}
                      label="Calorias (kcal)"
                      placeholder="Ex.: 450"
                      value={kcal}
                      onChange={(e) => setKcal(e.target.value)}
                    />
                    <Input
                      id="comp-protein"
                      type="number"
                      step="0.1"
                      min={0}
                      max={400}
                      label="Proteína (g)"
                      placeholder="Ex.: 32"
                      value={proteinG}
                      onChange={(e) => setProteinG(e.target.value)}
                    />
                  </div>

                  <label className={styles.checkboxRow}>
                    <input
                      type="checkbox"
                      checked={savePreset}
                      onChange={(e) => setSavePreset(e.target.checked)}
                    />
                    <span>Salvar nos favoritos para relançar com 1 toque</span>
                  </label>

                  <Button type="submit" variant="primary" fullWidth disabled={mealBusy}>
                    {mealBusy ? 'Salvando...' : 'Adicionar refeição'}
                  </Button>
                </form>
              </Card>
            </div>

            <div className={styles.column}>
              <SectionHeader title="Favoritos (1 toque)" />
              {!data || data.presets.length === 0 ? (
                <Card compact>
                  <p className={styles.meta}>
                    Marque &ldquo;Salvar nos favoritos&rdquo; ao adicionar uma refeição recorrente.
                  </p>
                </Card>
              ) : (
                <div className={styles.list}>
                  {data.presets.map((preset) => (
                    <div key={preset.id} className={styles.row}>
                      <div className={styles.copy}>
                        <span className={styles.title}>
                          <Star size={13} strokeWidth={1.75} className={styles.starIcon} aria-hidden="true" />
                          {preset.title}
                        </span>
                        <span className={styles.meta}>
                          {getMealSlotLabel(preset.mealSlot)} · {preset.kcal} kcal ·{' '}
                          {preset.proteinG}g prot. · {preset.useCount}x
                        </span>
                      </div>
                      <div className={styles.rowActions}>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleRelaunchPreset(preset)}
                          disabled={mealBusy}
                        >
                          Lançar
                        </Button>
                        <button
                          type="button"
                          className={styles.deleteBtn}
                          onClick={() => void handleDeletePreset(preset.id)}
                          aria-label={`Remover favorito ${preset.title}`}
                        >
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <SectionHeader title="Registros de hoje" />
              {!data || data.logs.length === 0 ? (
                <EmptyState
                  title="Nada registrado hoje"
                  description="Adicione uma refeição, favorito ou água para acompanhar o dia."
                />
              ) : (
                <div className={styles.list}>
                  {data.logs.map((log) => (
                    <div key={log.id} className={styles.row}>
                      <div className={styles.copy}>
                        <span className={styles.title}>{log.title}</span>
                        <span className={styles.meta}>
                          {log.logType === 'water'
                            ? `${log.waterMl} ml · ${formatTimePtBr(log.createdAt)}`
                            : `${getMealSlotLabel(log.mealSlot)} · ${log.kcal} kcal · ${log.proteinG}g prot. · ${formatTimePtBr(log.createdAt)}`}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={styles.deleteBtn}
                        onClick={() => void handleDeleteLog(log.id)}
                        aria-label={`Desfazer ${log.title}`}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <Sheet
        open={targetsOpen}
        onClose={() => setTargetsOpen(false)}
        title="Metas do Compañero"
      >
        <form onSubmit={(e) => void handleSaveTargets(e)} className={styles.form}>
          <div className={styles.row2}>
            <Input
              id="target-kcal"
              type="number"
              min={800}
              max={10000}
              label="Meta base (kcal)"
              value={tKcalBase}
              onChange={(e) => setTKcalBase(e.target.value)}
              required
            />
            <Input
              id="target-bonus"
              type="number"
              min={0}
              max={3000}
              label="Reserva bônus (kcal)"
              value={tBonus}
              onChange={(e) => setTBonus(e.target.value)}
              required
            />
          </div>
          <div className={styles.row2}>
            <Input
              id="target-protein"
              type="number"
              min={20}
              max={500}
              label="Proteína (g/dia)"
              value={tProtein}
              onChange={(e) => setTProtein(e.target.value)}
              required
            />
            <Input
              id="target-water"
              type="number"
              min={500}
              max={10000}
              label="Água (ml/dia)"
              value={tWater}
              onChange={(e) => setTWater(e.target.value)}
              required
            />
          </div>
          <Button type="submit" variant="primary" fullWidth disabled={targetsBusy}>
            {targetsBusy ? 'Salvando...' : 'Salvar metas'}
          </Button>
        </form>
      </Sheet>
    </ModuleGuard>
  );
}
