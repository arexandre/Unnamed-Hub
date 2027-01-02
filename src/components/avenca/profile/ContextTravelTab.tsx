'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CloudSun, MapPin, Plane, RefreshCw } from 'lucide-react';
import type {
  AvencaContextEntry,
  AvencaProfileState,
  TravelScenario,
} from '@/core/avenca/types';
import type { AvencaWeatherSnapshot } from '@/core/avenca/weather';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Toggle } from '@/components/ui/Toggle';
import styles from '../Avenca.module.scss';

export interface ContextTravelTabProps {
  profile: AvencaProfileState;
  contextEntries: AvencaContextEntry[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

export function ContextTravelTab({
  profile,
  contextEntries,
  onRefresh,
  onNotify,
}: ContextTravelTabProps) {
  const [city, setCity] = useState(profile.city || '');
  const [travelMode, setTravelMode] = useState(profile.travelMode);
  const [travelScenario, setTravelScenario] = useState<TravelScenario>(profile.travelScenario);
  const [weather, setWeather] = useState<AvencaWeatherSnapshot | null>(null);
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
      };
      if (res.ok && json.ok && json.weather) {
        setWeather(json.weather);
      }
    } finally {
      setLoadingWeather(false);
    }
  }, []);

  useEffect(() => {
    void loadWeather();
  }, [loadWeather]);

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
        onNotify('Clima e Modo Viagem atualizados.');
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
        onNotify('Contexto registrado com extração automática de #tags.');
        await onRefresh();
      } else {
        onNotify('Erro ao salvar diário de contexto.', 'alert');
      }
    } catch {
      onNotify('Sem conexão ao registrar contexto.', 'alert');
    } finally {
      setSavingCtx(false);
    }
  }

  return (
    <div className={styles.stack}>
      {/* Weather + Travel Mode */}
      <Card compact>
        <form onSubmit={(e) => void handleSaveLocation(e)} className={styles.stack}>
          <div className={styles.rowBetween}>
            <strong className={styles.stepTitle}>
              <Plane size={14} style={{ display: 'inline', marginRight: 6 }} />
              Clima &amp; Modo Viagem
            </strong>
            <button
              type="button"
              className={styles.miniBtn}
              disabled={loadingWeather}
              onClick={() => void loadWeather(city.trim())}
            >
              <RefreshCw size={12} />
              <span>{loadingWeather ? 'Atualizando...' : 'Atualizar clima'}</span>
            </button>
          </div>

          {weather ? (
            <div className={styles.guardBanner}>
              <CloudSun size={18} aria-hidden="true" />
              <div className={styles.stack} style={{ gap: 2 }}>
                <strong>
                  <MapPin size={12} style={{ display: 'inline', marginRight: 4 }} />
                  {weather.city} · {weather.temperatureC}°C · Umidade {weather.humidityPct}% · UV{' '}
                  {weather.uvIndex}
                </strong>
                <span>{weather.advice}</span>
              </div>
            </div>
          ) : null}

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
            description="Adapta recomendações de barreira e FPS para o cenário selecionado."
          />

          <Select
            id="ctx-scenario"
            label="Cenário de Viagem / Fallback"
            value={travelScenario}
            onChange={(e) => setTravelScenario(e.target.value as TravelScenario)}
          >
            <option value="coastal_uv">Litoral / UV Alto</option>
            <option value="mountain_cold">Serra / Frio &amp; Vento</option>
            <option value="arid_ac">Ar-condicionado / Clima Seco</option>
          </Select>

          <Button type="submit" variant="primary" fullWidth disabled={savingLoc}>
            {savingLoc ? 'Salvando...' : 'Salvar Local & Viagem'}
          </Button>
        </form>
      </Card>

      {/* Context Diary */}
      <Card compact>
        <form onSubmit={(e) => void handleSubmitContext(e)} className={styles.stack}>
          <strong className={styles.stepTitle}>Diário de Contexto &amp; Missões</strong>
          <p className={styles.stepMeta}>
            Sono &gt;= 7h e Água &gt;= 2L completam automaticamente suas missões diárias (+10 pts cada).
          </p>

          <div>
            <span className={styles.fieldLabel}>Estresse do dia ({stressLevel}/5)</span>
            <div className={styles.chipStrip}>
              {[1, 2, 3, 4, 5].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={`${styles.dayChip} ${stressLevel === lvl ? styles.dayChipActive : ''}`}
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
            label="Notas do dia (NLP automático)"
            placeholder="Ex.: Banho quente demorado, passei lâmina no queixo e fiquei no ar-condicionado..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />

          <Button type="submit" variant="primary" fullWidth disabled={savingCtx}>
            {savingCtx ? 'Registrando...' : 'Registrar no Diário de Contexto'}
          </Button>
        </form>
      </Card>

      {/* Recent context entries */}
      {contextEntries.length > 0 ? (
        <Card compact>
          <div className={styles.stack}>
            <strong className={styles.stepTitle}>Registros Recentes</strong>
            <div className={styles.stepList}>
              {contextEntries.slice(0, 8).map((entry) => (
                <div key={entry.id} className={styles.stepRow}>
                  <div className={styles.stepCopy}>
                    <span className={styles.stepTitle}>
                      {entry.createdAt.slice(0, 10)} · Estresse {entry.stressLevel}/5
                    </span>
                    <span className={styles.stepMeta}>{entry.rawText}</span>
                    {entry.biologicalInsight ? (
                      <span className={styles.stepNote}>{entry.biologicalInsight}</span>
                    ) : null}
                    {entry.extractedTags.length > 0 ? (
                      <div className={styles.chipStrip} style={{ marginTop: 4 }}>
                        {entry.extractedTags.map((tag) => (
                          <span key={tag} className={styles.tagPill}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
