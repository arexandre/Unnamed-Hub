'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CloudSun, MapPin, Moon, Pencil, Plus, RefreshCw, Sun, X } from 'lucide-react';
import type {
  AvencaContextEntry,
  AvencaProfileState,
  AvencaSolarInfo,
  TravelScenario,
} from '@/core/avenca/types';
import type { AvencaWeatherSnapshot } from '@/core/avenca/weather';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Toggle } from '@/components/ui/Toggle';
import styles from '../Avenca.module.scss';

const SCENARIO_LABELS: Record<TravelScenario, string> = {
  coastal_uv: 'Litoral / UV Alto',
  mountain_cold: 'Serra / Frio & Vento',
  arid_ac: 'Ar-condicionado / Clima Seco',
};

export interface ContextTravelTabProps {
  profile: AvencaProfileState;
  solar?: AvencaSolarInfo | null;
  contextEntries: AvencaContextEntry[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

export function ContextTravelTab({
  profile,
  solar,
  contextEntries,
  onRefresh,
  onNotify,
}: ContextTravelTabProps) {
  const [editingLoc, setEditingLoc] = useState(false);
  const [diaryOpen, setDiaryOpen] = useState(false);

  const [city, setCity] = useState(profile.city || '');
  const [travelMode, setTravelMode] = useState(profile.travelMode);
  const [travelScenario, setTravelScenario] = useState<TravelScenario>(profile.travelScenario);
  const [weather, setWeather] = useState<AvencaWeatherSnapshot | null>(null);
  const [weatherSolar, setWeatherSolar] = useState<AvencaSolarInfo | null>(solar ?? null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [savingLoc, setSavingLoc] = useState(false);

  // Context diary form
  const [stressLevel, setStressLevel] = useState(3);
  const [sleepHours, setSleepHours] = useState('7.5');
  const [waterLiters, setWaterLiters] = useState('2.0');
  const [rawText, setRawText] = useState('');
  const [savingCtx, setSavingCtx] = useState(false);

  const loadWeather = useCallback(async (targetCity?: string) => {
    setLoadingWeather(true);
    try {
      const qs =
        targetCity !== undefined ? `?city=${encodeURIComponent(targetCity)}` : '';
      const res = await fetch(`/api/avenca/weather${qs}`, { cache: 'no-store' });
      const json = (await res.json()) as {
        ok: boolean;
        weather?: AvencaWeatherSnapshot;
        solar?: AvencaSolarInfo;
      };
      if (res.ok && json.ok) {
        if (json.weather) setWeather(json.weather);
        if (json.solar) setWeatherSolar(json.solar);
      }
    } finally {
      setLoadingWeather(false);
    }
  }, []);

  useEffect(() => {
    void loadWeather();
  }, [loadWeather]);

  function openLocationEditor() {
    setCity(profile.city || '');
    setTravelMode(profile.travelMode);
    setTravelScenario(profile.travelScenario);
    setEditingLoc(true);
  }

  async function handleSaveLocation(e: React.FormEvent) {
    e.preventDefault();
    if (savingLoc) return;
    setSavingLoc(true);
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: city.trim(),
          travelMode,
          travelScenario,
        }),
      });
      if (res.ok) {
        setEditingLoc(false);
        onNotify('Cidade, clima e ciclo solar atualizados.');
        await Promise.all([onRefresh(), loadWeather(city.trim())]);
      }
    } catch {
      onNotify('Erro ao atualizar cidade/viagem.', 'alert');
    } finally {
      setSavingLoc(false);
    }
  }

  async function handleSubmitContext(e: React.FormEvent) {
    e.preventDefault();
    if (savingCtx) return;
    setSavingCtx(true);
    try {
      const res = await fetch('/api/avenca/context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stressLevel,
          sleepHours: sleepHours.trim() ? Number(sleepHours.replace(',', '.')) : null,
          waterLiters: waterLiters.trim() ? Number(waterLiters.replace(',', '.')) : null,
          rawText: rawText.trim(),
        }),
      });
      if (res.ok) {
        setRawText('');
        setDiaryOpen(false);
        onNotify('Diário registrado.');
        await onRefresh();
      } else {
        onNotify('Erro ao salvar diário.', 'alert');
      }
    } catch {
      onNotify('Sem conexão ao registrar diário.', 'alert');
    } finally {
      setSavingCtx(false);
    }
  }

  const effectiveSolar = weatherSolar ?? solar ?? null;

  return (
    <div className={styles.stack}>
      {/* Summary-first City, Solar & Travel Card */}
      <Card compact>
        {!editingLoc ? (
          <div className={styles.stack}>
            <div className={styles.rowBetween}>
              <div className={styles.stepCopy}>
                <strong className={styles.stepTitle}>Cidade, Clima &amp; Sol</strong>
                <span className={styles.stepMeta}>
                  A cidade define o nascer e o pôr do sol (Araci / Jaci) automaticamente.
                </span>
              </div>
              <div className={styles.rowGap2}>
                <button
                  type="button"
                  className={styles.miniBtn}
                  disabled={loadingWeather}
                  onClick={() => void loadWeather(profile.city || undefined)}
                >
                  <RefreshCw size={12} />
                  <span>{loadingWeather ? '...' : 'Atualizar'}</span>
                </button>
                <Button size="sm" variant="secondary" onClick={openLocationEditor}>
                  <Pencil size={13} aria-hidden="true" />
                  <span>Editar</span>
                </Button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: 'var(--space-2)',
              }}
            >
              <div className={styles.turnoRow} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                <span className={styles.kpiLabel}>
                  <MapPin size={11} style={{ display: 'inline', marginRight: 3 }} />
                  Cidade
                </span>
                <strong className={styles.stepTitle}>
                  {profile.city || 'Não definida'}
                </strong>
              </div>

              <div className={styles.turnoRow} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                <span className={styles.kpiLabel}>
                  {effectiveSolar?.isDaytime ? (
                    <Sun size={11} style={{ display: 'inline', marginRight: 3 }} />
                  ) : (
                    <Moon size={11} style={{ display: 'inline', marginRight: 3 }} />
                  )}
                  Ciclo Solar
                </span>
                <strong className={styles.stepTitle}>
                  {effectiveSolar
                    ? `${effectiveSolar.sunriseHhmm} – ${effectiveSolar.sunsetHhmm}`
                    : '06:00 – 18:00'}
                </strong>
              </div>

              <div className={styles.turnoRow} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                <span className={styles.kpiLabel}>Modo Viagem</span>
                <strong className={styles.stepTitle}>
                  {profile.travelMode ? SCENARIO_LABELS[profile.travelScenario] : 'Desativado'}
                </strong>
              </div>
            </div>

            {weather ? (
              <div className={styles.guardBanner}>
                <CloudSun size={18} aria-hidden="true" />
                <div className={styles.stack} style={{ gap: 2 }}>
                  <strong>
                    {weather.city} · {weather.temperatureC}°C · Umidade {weather.humidityPct}% · UV{' '}
                    {weather.uvIndex}
                  </strong>
                  <span>{weather.advice}</span>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <form onSubmit={(e) => void handleSaveLocation(e)} className={styles.stack}>
            <div className={styles.rowBetween}>
              <strong className={styles.stepTitle}>Editar Cidade &amp; Viagem</strong>
              <Button size="sm" variant="ghost" type="button" onClick={() => setEditingLoc(false)}>
                <X size={14} aria-hidden="true" />
                <span>Cancelar</span>
              </Button>
            </div>

            <Input
              id="ctx-city"
              label="Cidade atual"
              placeholder="Ex.: São Paulo, Florianópolis, Curitiba..."
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />

            <Toggle
              checked={travelMode}
              onChange={setTravelMode}
              label="Ativar Modo Viagem"
              description="Adapta orientações de hidratação e FPS para o clima do destino."
            />

            <Select
              id="ctx-scenario"
              label="Cenário de Viagem / Referência"
              value={travelScenario}
              onChange={(e) => setTravelScenario(e.target.value as TravelScenario)}
            >
              <option value="coastal_uv">Litoral / UV Alto</option>
              <option value="mountain_cold">Serra / Frio &amp; Vento</option>
              <option value="arid_ac">Ar-condicionado / Clima Seco</option>
            </Select>

            <Button type="submit" variant="primary" fullWidth disabled={savingLoc}>
              {savingLoc ? 'Salvando...' : 'Salvar local e viagem'}
            </Button>
          </form>
        )}
      </Card>

      {/* Collapsible Context Diary */}
      <Card compact>
        <div className={styles.stack}>
          <div className={styles.rowBetween}>
            <div className={styles.stepCopy}>
              <strong className={styles.stepTitle}>Diário de Rotina</strong>
              <span className={styles.stepMeta}>
                Sono &ge; 7h e Água &ge; 2L somam pontos nas missões do dia.
              </span>
            </div>
            <Button
              size="sm"
              variant={diaryOpen ? 'ghost' : 'secondary'}
              onClick={() => setDiaryOpen((prev) => !prev)}
            >
              {diaryOpen ? <X size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
              <span>{diaryOpen ? 'Fechar' : 'Registrar hoje'}</span>
            </Button>
          </div>

          {diaryOpen ? (
            <form onSubmit={(e) => void handleSubmitContext(e)} className={styles.stack}>
              <div>
                <span className={styles.fieldLabel}>Estresse do dia ({stressLevel}/5)</span>
                <div className={styles.chipStrip}>
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      className={`${styles.dayChip} ${
                        stressLevel === lvl ? styles.dayChipActive : ''
                      }`}
                      onClick={() => setStressLevel(lvl)}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.formGrid2}>
                <Input
                  id="ctx-sleep"
                  type="number"
                  step="0.5"
                  min="0"
                  max="24"
                  label="Sono (horas)"
                  value={sleepHours}
                  onChange={(e) => setSleepHours(e.target.value)}
                />
                <Input
                  id="ctx-water"
                  type="number"
                  step="0.2"
                  min="0"
                  max="10"
                  label="Água (litros)"
                  value={waterLiters}
                  onChange={(e) => setWaterLiters(e.target.value)}
                />
              </div>

              <Textarea
                id="ctx-raw"
                label="Notas do dia"
                placeholder="Ex.: Banho quente demorado, passei lâmina no queixo e fiquei no ar-condicionado..."
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
              />

              <Button type="submit" variant="primary" fullWidth disabled={savingCtx}>
                {savingCtx ? 'Registrando...' : 'Salvar registro'}
              </Button>
            </form>
          ) : null}

          {contextEntries.length > 0 ? (
            <div className={styles.stepList}>
              {contextEntries.slice(0, 6).map((entry) => (
                <div key={entry.id} className={styles.turnoRow}>
                  <div className={styles.stepCopy}>
                    <span className={styles.stepTitle}>
                      {entry.createdAt.slice(0, 10)} · Estresse {entry.stressLevel}/5
                    </span>
                    <span className={styles.stepMeta}>{entry.rawText}</span>
                    {entry.biologicalInsight ? (
                      <span className={styles.stepNote}>{entry.biologicalInsight}</span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
