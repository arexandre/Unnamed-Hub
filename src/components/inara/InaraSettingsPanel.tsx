'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bot, CheckCircle2, CloudSun, ExternalLink, Play, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ModuleRulesEditor } from '@/components/settings/ModuleRulesEditor';
import type { InaraAutoTaskRule } from '@/core/inara/autoTasks';
import { buildTelegramDeepLink } from '@/core/inara/telegramGuards';
import { InaraAutoTasksSection } from './InaraAutoTasksSection';
import styles from './InaraWorkspace.module.scss';

interface ResidentStat {
  userId: string;
  displayName: string;
  telegramLinked: boolean;
  telegramUsername: string;
}

interface HouseSettings {
  personaMode: 'acolhedora' | 'sindica' | 'relutante';
  sarcasmLevel: number;
  idleTimeMin: number;
  houseAddress: string;
  houseRules: string;
  customPersonaNotes: string;
}

interface ShortcutItem {
  id: string;
  command: string;
  title: string;
  responseText: string;
  isActive: boolean;
}

interface RoutineItem {
  id: string;
  routineKey: string;
  name: string;
  scheduleHhmm: string | null;
  isActive: boolean;
  lastRunAt: string | null;
}

export function InaraSettingsPanel({
  embedded = false,
  isResident = false,
  onNotify,
  onDataChanged,
}: {
  embedded?: boolean;
  isResident?: boolean;
  onNotify?: (msg: string, tone?: 'ok' | 'err') => void;
  onDataChanged?: () => void;
}) {
  const [localFeedback, setLocalFeedback] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [residentStats, setResidentStats] = useState<ResidentStat[]>([]);
  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>([]);
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [autoTaskRules, setAutoTaskRules] = useState<InaraAutoTaskRule[]>([]);
  const [weatherCity, setWeatherCity] = useState('Araguari');
  const [rainPct, setRainPct] = useState(0);
  const [botUsername, setBotUsername] = useState<string | null>(null);
  const [linkCode, setLinkCode] = useState<{
    code: string;
    expiresAt: string;
    deepLink: string | null;
  } | null>(null);

  const [settingsForm, setSettingsForm] = useState<HouseSettings>({
    personaMode: 'sindica',
    sarcasmLevel: 2,
    idleTimeMin: 180,
    houseAddress: '',
    houseRules: '',
    customPersonaNotes: '',
  });

  const [shortcutCmd, setShortcutCmd] = useState('');
  const [shortcutTitle, setShortcutTitle] = useState('');
  const [shortcutResp, setShortcutResp] = useState('');
  const [customRoutineName, setCustomRoutineName] = useState('');
  const [customRoutineHhmm, setCustomRoutineHhmm] = useState('14:00');

  const notify = useCallback(
    (msg: string, tone: 'ok' | 'err' = 'ok') => {
      if (onNotify) {
        onNotify(msg, tone);
      } else {
        setLocalFeedback({ msg, tone });
        window.setTimeout(() => setLocalFeedback(null), 4000);
      }
    },
    [onNotify]
  );

  const apiRoot = isResident ? '/api/inara/morador' : '/api/inara';

  const loadSettingsData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiRoot}/v2`, { cache: 'no-store' });
      const json = (await res.json()) as {
        ok?: boolean;
        houseSettings?: HouseSettings;
        residentStats?: ResidentStat[];
        shortcuts?: ShortcutItem[];
        routines?: RoutineItem[];
        autoTaskRules?: InaraAutoTaskRule[];
        weatherCity?: string;
        weather?: { precipitationProbabilityPct?: number } | null;
        telegramBotUsername?: string | null;
      };
      if (res.ok && json.ok) {
        if (json.houseSettings) setSettingsForm(json.houseSettings);
        setResidentStats(json.residentStats ?? []);
        setShortcuts(json.shortcuts ?? []);
        setRoutines(json.routines ?? []);
        setAutoTaskRules(json.autoTaskRules ?? []);
        if (json.weatherCity) setWeatherCity(json.weatherCity);
        setRainPct(json.weather?.precipitationProbabilityPct ?? 0);
        setBotUsername(json.telegramBotUsername ?? null);
      }
    } catch {
      notify('Erro ao carregar ajustes da Inara.', 'err');
    } finally {
      setLoading(false);
    }
  }, [apiRoot, notify]);

  useEffect(() => {
    void loadSettingsData();
  }, [loadSettingsData]);

  const handleRefresh = useCallback(() => {
    void loadSettingsData();
    onDataChanged?.();
  }, [loadSettingsData, onDataChanged]);

  async function handleGenerateLinkCode() {
    const endpoint = isResident
      ? '/api/inara/morador/telegram-link'
      : '/api/inara/telegram/link-code';
    const res = await fetch(endpoint, { method: 'POST' });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      expiresAt?: string;
      botUsername?: string | null;
      deepLink?: string | null;
    };
    if (res.ok && json.ok && json.code) {
      const resolvedUser = json.botUsername ?? botUsername;
      if (resolvedUser) setBotUsername(resolvedUser);
      setLinkCode({
        code: json.code,
        expiresAt: json.expiresAt || '',
        deepLink: json.deepLink ?? buildTelegramDeepLink(resolvedUser, json.code),
      });
      notify('Código gerado! Válido por 10 minutos.');
    } else {
      notify('Erro ao gerar código de vínculo.', 'err');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/inara/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settingsForm),
    });
    if (res.ok) {
      notify('Preferências da Inara salvas!');
      handleRefresh();
    } else {
      notify('Erro ao salvar preferências.', 'err');
    }
  }

  async function handleSaveWeatherCity(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/inara/auto-tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weatherCity: weatherCity.trim() || 'Araguari' }),
    });
    if (res.ok) {
      notify('Cidade do clima da casa atualizada!');
      handleRefresh();
    } else {
      notify('Erro ao atualizar cidade do clima.', 'err');
    }
  }

  async function handleAddShortcut(e: React.FormEvent) {
    e.preventDefault();
    if (!shortcutCmd.trim() || !shortcutResp.trim()) return;
    const res = await fetch('/api/inara/shortcuts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        command: shortcutCmd.trim(),
        title: shortcutTitle.trim() || shortcutCmd.trim(),
        responseText: shortcutResp.trim(),
      }),
    });
    if (res.ok) {
      setShortcutCmd('');
      setShortcutTitle('');
      setShortcutResp('');
      notify('Atalho salvo!');
      handleRefresh();
    }
  }

  async function handleToggleRoutine(routineKey: string, isActive: boolean) {
    await fetch('/api/inara/routines', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routineKey, isActive: !isActive }),
    });
    handleRefresh();
  }

  async function handleRunRoutineNow(routineKey: string) {
    const res = await fetch('/api/inara/routines/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routineKey }),
    });
    const json = (await res.json().catch(() => ({}))) as { summary?: string };
    notify(json.summary || 'Rotina executada!');
    handleRefresh();
  }

  return (
    <div className={embedded ? styles.embeddedStack : styles.stackList}>
      {localFeedback && (
        <div className={localFeedback.tone === 'ok' ? styles.bannerOk : styles.bannerErr}>
          {localFeedback.msg}
        </div>
      )}

      <section className={styles.sectionCard}>
        <h2 className={styles.sectionTitle}>
          <span>
            <Bot size={16} aria-hidden="true" /> Vincular meu Telegram
          </span>
          <Button size="sm" onClick={() => void handleGenerateLinkCode()}>
            Gerar código de vínculo
          </Button>
        </h2>
        <p className={styles.subtitle}>
          Conecte seu Telegram à Inara em 1 toque ou enviando <code>/vincular CODIGO</code> no chat
          do bot.
        </p>

        {linkCode && (
          <div className={styles.linkCodePanel}>
            {linkCode.deepLink ? (
              <a
                href={linkCode.deepLink}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.deepLinkBtn}
              >
                <ExternalLink size={14} aria-hidden="true" />
                <span>Abrir no Telegram e vincular</span>
              </a>
            ) : null}
            <div className={styles.codeBox}>/vincular {linkCode.code}</div>
          </div>
        )}

        <div className={styles.availabilityGrid}>
          {residentStats.map((r) => (
            <div key={r.userId} className={styles.availChip}>
              <CheckCircle2 size={14} aria-hidden="true" />
              <strong>{r.displayName}</strong>
              <span>
                {r.telegramLinked
                  ? `Vinculado (${r.telegramUsername || 'Telegram'})`
                  : 'Não vinculado'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {!isResident && !loading && (
        <>
          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>
              <span>
                <CloudSun size={16} aria-hidden="true" /> Clima da Casa
              </span>
            </h2>
            <p className={styles.subtitle}>
              Usado no Jornal da Casa, no Bom Dia do Telegram e nos avisos de chuva para tarefas
              como lavar roupas.
            </p>
            <form className={styles.formRow} onSubmit={(e) => void handleSaveWeatherCity(e)}>
              <div className={styles.field}>
                <label className={styles.fieldLabel}>Cidade da casa</label>
                <input
                  className={styles.input}
                  value={weatherCity}
                  onChange={(e) => setWeatherCity(e.target.value)}
                  placeholder="Ex.: Araguari"
                  required
                />
              </div>
              <Button type="submit" size="sm">
                Salvar cidade
              </Button>
            </form>
          </section>

          <InaraAutoTasksSection
            rules={autoTaskRules}
            rainProbabilityPct={rainPct}
            weatherCity={weatherCity}
            onChanged={handleRefresh}
            onNotify={notify}
          />

          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>Persona & Regras da Casa</h2>
            <form className={styles.stackList} onSubmit={(e) => void handleSaveSettings(e)}>
              <div className={styles.formRow}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel}>Modo de Persona</label>
                  <select
                    className={styles.select}
                    value={settingsForm.personaMode}
                    onChange={(e) =>
                      setSettingsForm((p) => ({
                        ...p,
                        personaMode: e.target.value as HouseSettings['personaMode'],
                      }))
                    }
                  >
                    <option value="acolhedora">Acolhedora</option>
                    <option value="sindica">Síndica</option>
                    <option value="relutante">Relutante (baixa energia)</option>
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel}>
                    Nível de humor ({settingsForm.sarcasmLevel}/3)
                  </label>
                  <input
                    className={styles.input}
                    type="range"
                    min={0}
                    max={3}
                    value={settingsForm.sarcasmLevel}
                    onChange={(e) =>
                      setSettingsForm((p) => ({
                        ...p,
                        sarcasmLevel: Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel}>Intervalo de lembrete (min)</label>
                  <input
                    className={styles.input}
                    type="number"
                    min={30}
                    max={1440}
                    value={settingsForm.idleTimeMin}
                    onChange={(e) =>
                      setSettingsForm((p) => ({
                        ...p,
                        idleTimeMin: Number(e.target.value),
                      }))
                    }
                  />
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel}>Endereço da Casa</label>
                <input
                  className={styles.input}
                  value={settingsForm.houseAddress}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, houseAddress: e.target.value }))
                  }
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel}>Regras da Casa</label>
                <textarea
                  className={styles.textarea}
                  value={settingsForm.houseRules}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, houseRules: e.target.value }))
                  }
                />
              </div>
              <div>
                <Button type="submit" size="sm">
                  Salvar preferências
                </Button>
              </div>
            </form>
          </section>

          <div className={styles.twoCol}>
            <section className={styles.sectionCard}>
              <h2 className={styles.sectionTitle}>Atalhos Rápidos (!wifi, !pix...)</h2>
              <form className={styles.formRow} onSubmit={(e) => void handleAddShortcut(e)}>
                <div className={styles.field} style={{ maxWidth: 120 }}>
                  <label className={styles.fieldLabel}>Comando</label>
                  <input
                    className={styles.input}
                    value={shortcutCmd}
                    onChange={(e) => setShortcutCmd(e.target.value)}
                    placeholder="!wifi"
                    required
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.fieldLabel}>Título</label>
                  <input
                    className={styles.input}
                    value={shortcutTitle}
                    onChange={(e) => setShortcutTitle(e.target.value)}
                    placeholder="Wi-Fi da Casa"
                  />
                </div>
                <div className={styles.field} style={{ minWidth: '100%' }}>
                  <label className={styles.fieldLabel}>Resposta</label>
                  <input
                    className={styles.input}
                    value={shortcutResp}
                    onChange={(e) => setShortcutResp(e.target.value)}
                    placeholder="Rede: ... / Senha: ..."
                    required
                  />
                </div>
                <Button type="submit" size="sm">
                  Salvar atalho
                </Button>
              </form>

              {shortcuts.map((s) => (
                <div key={s.id} className={styles.listItem}>
                  <div>
                    <code>{s.command}</code> · <strong>{s.title}</strong>
                    <div className={styles.subtitle}>{s.responseText}</div>
                  </div>
                  <button
                    type="button"
                    className={styles.miniBtn}
                    onClick={() =>
                      void fetch(`/api/inara/shortcuts?id=${encodeURIComponent(s.id)}`, {
                        method: 'DELETE',
                      }).then(() => handleRefresh())
                    }
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </section>

            <section className={styles.sectionCard}>
              <h2 className={styles.sectionTitle}>Envios & Lembretes Agendados</h2>
              <form
                className={styles.formRow}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!customRoutineName.trim()) return;
                  const res = await fetch('/api/inara/routines', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      name: customRoutineName.trim(),
                      scheduleHhmm: customRoutineHhmm,
                      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
                    }),
                  });
                  if (res.ok) {
                    setCustomRoutineName('');
                    notify('Lembrete agendado criado!');
                    handleRefresh();
                  }
                }}
              >
                <div className={styles.field}>
                  <label className={styles.fieldLabel}>Novo lembrete</label>
                  <input
                    className={styles.input}
                    value={customRoutineName}
                    onChange={(e) => setCustomRoutineName(e.target.value)}
                    placeholder="Ex.: Conferir fechaduras"
                  />
                </div>
                <div className={styles.field} style={{ maxWidth: 110 }}>
                  <label className={styles.fieldLabel}>Horário</label>
                  <input
                    className={styles.input}
                    type="time"
                    value={customRoutineHhmm}
                    onChange={(e) => setCustomRoutineHhmm(e.target.value)}
                  />
                </div>
                <Button type="submit" size="sm">
                  Criar
                </Button>
              </form>

              {routines.map((rt) => (
                <div key={rt.id} className={styles.listItem}>
                  <div>
                    <strong>{rt.name}</strong>
                    <div className={styles.subtitle}>
                      {rt.scheduleHhmm ? `Horário: ${rt.scheduleHhmm}` : 'Intervalo'} ·{' '}
                      {rt.isActive ? 'Ativa' : 'Pausada'}
                    </div>
                  </div>
                  <div className={styles.inlineActions}>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      onClick={() => void handleToggleRoutine(rt.routineKey, rt.isActive)}
                    >
                      {rt.isActive ? 'Pausar' : 'Ativar'}
                    </button>
                    <button
                      type="button"
                      className={`${styles.miniBtn} ${styles.miniBtnPrimary}`}
                      onClick={() => void handleRunRoutineNow(rt.routineKey)}
                    >
                      <Play size={11} aria-hidden="true" /> Agora
                    </button>
                    {rt.routineKey.startsWith('custom_') && (
                      <button
                        type="button"
                        className={styles.miniBtn}
                        onClick={() =>
                          void fetch(
                            `/api/inara/routines?key=${encodeURIComponent(rt.routineKey)}`,
                            { method: 'DELETE' }
                          ).then(() => handleRefresh())
                        }
                      >
                        <Trash2 size={11} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </section>
          </div>

          <ModuleRulesEditor moduleKey="inara" embedded />
        </>
      )}
    </div>
  );
}
