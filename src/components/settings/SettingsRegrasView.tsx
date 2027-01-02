'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  DEFAULT_ALL_MODULE_RULES,
  type AcademiaPlannedSession,
  type AcademiaSessionSlot,
  type AllModuleRules,
  type CompaneroDayType,
  type ObligationLevel,
  type RuleModuleKey,
} from '@/core/rules/moduleRules';
import { WORKOUT_SPLITS } from '@/core/sprint2/academia';
import { INARA_AREAS } from '@/core/sprint3/inara';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './SettingsRegras.module.scss';

const MODULE_TABS: { key: RuleModuleKey; label: string }[] = [
  { key: 'academia', label: 'Academia' },
  { key: 'avenca', label: 'Avenca' },
  { key: 'companero', label: 'Compañero' },
  { key: 'leitura', label: 'Leitura' },
  { key: 'inara', label: 'Inara' },
];

const WEEKDAYS = [
  { index: 0, short: 'D', label: 'Dom' },
  { index: 1, short: 'S', label: 'Seg' },
  { index: 2, short: 'T', label: 'Ter' },
  { index: 3, short: 'Q', label: 'Qua' },
  { index: 4, short: 'Q', label: 'Qui' },
  { index: 5, short: 'S', label: 'Sex' },
  { index: 6, short: 'S', label: 'Sáb' },
];

const DAY_TYPES: { key: CompaneroDayType; label: string; desc: string }[] = [
  { key: 'default', label: 'Dia padrão', desc: 'Dias úteis com 1 treino programado.' },
  {
    key: 'double_training',
    label: 'Dia de treino duplo',
    desc: 'Ativa automaticamente quando a grade da Academia tem 2+ sessões no dia.',
  },
  {
    key: 'weekend_rest',
    label: 'Fim de semana / Descanso',
    desc: 'Sábado, domingo ou dias sem treino na grade.',
  },
];

function isRuleTab(val: string | null): val is RuleModuleKey {
  return (
    val === 'academia' ||
    val === 'avenca' ||
    val === 'companero' ||
    val === 'leitura' ||
    val === 'inara'
  );
}

export function SettingsRegrasView() {
  const searchParams = useSearchParams();
  const { refreshProgress } = useSession();

  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<RuleModuleKey>(isRuleTab(initialTab) ? initialTab : 'academia');
  const [rules, setRules] = useState<AllModuleRules>(DEFAULT_ALL_MODULE_RULES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'alert'>('ok');

  // Academia weekly editor state
  const [selectedDay, setSelectedDay] = useState<number>(1); // Monday
  const [sesLabel, setSesLabel] = useState('');
  const [sesSplit, setSesSplit] = useState<string>('Inferiores');
  const [sesTime, setSesTime] = useState('06:30');
  const [sesSlot, setSesSlot] = useState<AcademiaSessionSlot>('manha');
  const [sesObligation, setSesObligation] = useState<ObligationLevel>('mandatory');
  const [sesPoints, setSesPoints] = useState('2');

  const show = useCallback((msg: string, tone: 'ok' | 'alert' = 'ok') => {
    setFeedback(msg);
    setFeedbackTone(tone);
    window.setTimeout(() => setFeedback(''), 3000);
  }, []);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (isRuleTab(paramTab)) setTab(paramTab);
  }, [searchParams]);

  useEffect(() => {
    fetch('/api/rules', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; moduleRules?: AllModuleRules } | null) => {
        if (data?.ok && data.moduleRules) {
          setRules(data.moduleRules);
        }
      })
      .catch(() => show('Sem conexão ao carregar regras.', 'alert'))
      .finally(() => setLoading(false));
  }, [show]);

  async function saveModule(moduleKey: RuleModuleKey, moduleConfig: unknown) {
    setSaving(true);
    try {
      const res = await fetch('/api/rules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleKey, moduleConfig }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        moduleRules?: AllModuleRules;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        show(json.error ?? 'Erro ao salvar regra.', 'alert');
        return;
      }
      if (json.moduleRules) setRules(json.moduleRules);
      void refreshProgress();
      show(`Regras de ${moduleKey} salvas.`);
    } catch {
      show('Sem conexão ao salvar regra.', 'alert');
    } finally {
      setSaving(false);
    }
  }

  function addAcademiaSession(e: React.FormEvent) {
    e.preventDefault();
    const label = sesLabel.trim() || `${sesSlot === 'noite' ? 'Treino Noite' : 'Treino'} - ${sesSplit}`;
    const newSession: AcademiaPlannedSession = {
      id: `ses_${selectedDay}_${Date.now()}`,
      label,
      split: sesSplit,
      time: sesTime,
      slot: sesSlot,
      obligation: sesObligation,
      points: Math.max(0, Math.min(10, Number(sesPoints) || 2)),
    };
    const nextSchedule = rules.academia.weeklySchedule.map((day) =>
      day.dayOfWeek === selectedDay
        ? { ...day, sessions: [...day.sessions, newSession] }
        : day
    );
    const nextAcademia = { ...rules.academia, weeklySchedule: nextSchedule };
    setRules((prev) => ({ ...prev, academia: nextAcademia }));
    setSesLabel('');
    void saveModule('academia', nextAcademia);
  }

  function removeAcademiaSession(dayOfWeek: number, sessionId: string) {
    const nextSchedule = rules.academia.weeklySchedule.map((day) =>
      day.dayOfWeek === dayOfWeek
        ? { ...day, sessions: day.sessions.filter((s) => s.id !== sessionId) }
        : day
    );
    const nextAcademia = { ...rules.academia, weeklySchedule: nextSchedule };
    setRules((prev) => ({ ...prev, academia: nextAcademia }));
    void saveModule('academia', nextAcademia);
  }

  function toggleAcademiaSessionObligation(dayOfWeek: number, sessionId: string) {
    const nextSchedule = rules.academia.weeklySchedule.map((day) =>
      day.dayOfWeek === dayOfWeek
        ? {
            ...day,
            sessions: day.sessions.map((s) =>
              s.id === sessionId
                ? {
                    ...s,
                    obligation: (s.obligation === 'mandatory' ? 'optional' : 'mandatory') as ObligationLevel,
                  }
                : s
            ),
          }
        : day
    );
    const nextAcademia = { ...rules.academia, weeklySchedule: nextSchedule };
    setRules((prev) => ({ ...prev, academia: nextAcademia }));
    void saveModule('academia', nextAcademia);
  }

  function toggleInaraArea(areaKey: string) {
    const current = rules.inara.visibleAreasOnHome;
    const nextAreas = current.includes(areaKey)
      ? current.filter((a) => a !== areaKey)
      : [...current, areaKey];
    const nextInara = { ...rules.inara, visibleAreasOnHome: nextAreas };
    setRules((prev) => ({ ...prev, inara: nextInara }));
  }

  const currentDaySchedule =
    rules.academia.weeklySchedule.find((d) => d.dayOfWeek === selectedDay)?.sessions ?? [];

  return (
    <>
      <PageHeader
        title="Regras dos Módulos"
        subtitle="Obrigatórios, opcionais, grade semanal e pesos"
        backHref="/ajustes"
      />

      <div className={styles.page}>
        {feedback ? (
          <p className={`${styles.feedback} ${feedbackTone === 'alert' ? styles.toneAlert : styles.toneOk}`}>
            {feedback}
          </p>
        ) : null}

        <div className={styles.tabBar} role="tablist" aria-label="Módulo">
          {MODULE_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`${styles.tabBtn} ${tab === t.key ? styles.tabActive : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <p className={styles.note}>Carregando suas regras...</p>
        ) : tab === 'academia' ? (
          <div className={styles.stack}>
            <SectionHeader title="Creatina diária" />
            <Card compact>
              <div className={styles.stack}>
                <div className={styles.grid3}>
                  <Select
                    id="ac-creat-ob"
                    label="Regra"
                    value={rules.academia.creatineObligation}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        academia: {
                          ...prev.academia,
                          creatineObligation: e.target.value as ObligationLevel,
                        },
                      }))
                    }
                  >
                    <option value="mandatory">Obrigatório</option>
                    <option value="optional">Opcional</option>
                    <option value="off">Desativado</option>
                  </Select>
                  <Input
                    id="ac-creat-time"
                    type="time"
                    label="Horário"
                    value={rules.academia.creatineTime}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        academia: { ...prev.academia, creatineTime: e.target.value },
                      }))
                    }
                  />
                  <Input
                    id="ac-creat-pts"
                    type="number"
                    min={0}
                    max={5}
                    label="Pontos"
                    value={String(rules.academia.creatinePoints)}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        academia: {
                          ...prev.academia,
                          creatinePoints: Number(e.target.value) || 0,
                        },
                      }))
                    }
                  />
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={saving}
                  onClick={() => void saveModule('academia', rules.academia)}
                >
                  Salvar regra da creatina
                </Button>
              </div>
            </Card>

            <SectionHeader title="Grade semanal de treinos (0, 1 ou 2+ por dia)" />
            <div className={styles.dayBar}>
              {WEEKDAYS.map((wd) => {
                const count =
                  rules.academia.weeklySchedule.find((d) => d.dayOfWeek === wd.index)?.sessions
                    .length ?? 0;
                const active = selectedDay === wd.index;
                return (
                  <button
                    key={wd.index}
                    type="button"
                    className={`${styles.dayBtn} ${active ? styles.dayBtnActive : ''}`}
                    onClick={() => setSelectedDay(wd.index)}
                  >
                    <span>{wd.short}</span>
                    <span className={styles.dayCount}>{count === 0 ? 'off' : `${count}x`}</span>
                  </button>
                );
              })}
            </div>

            <Card compact>
              <div className={styles.stack}>
                <span className={styles.sessionTitle}>
                  {WEEKDAYS[selectedDay]?.label} —{' '}
                  {currentDaySchedule.length === 0
                    ? 'Descanso programado (não quebra ofensiva)'
                    : `${currentDaySchedule.length} sessão(ões) programada(s)`}
                </span>

                {currentDaySchedule.length > 0 ? (
                  <div className={styles.sessionList}>
                    {currentDaySchedule.map((ses) => (
                      <div key={ses.id} className={styles.sessionRow}>
                        <div className={styles.sessionCopy}>
                          <span className={styles.sessionTitle}>{ses.label}</span>
                          <span className={styles.sessionMeta}>
                            {ses.time} · {ses.split} · {ses.slot} · +{ses.points} pt(s)
                          </span>
                        </div>
                        <div className={styles.sessionActions}>
                          <button
                            type="button"
                            className={styles.miniBtn}
                            onClick={() => toggleAcademiaSessionObligation(selectedDay, ses.id)}
                          >
                            {ses.obligation === 'mandatory' ? 'Obrigatório' : 'Opcional'}
                          </button>
                          <button
                            type="button"
                            className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
                            onClick={() => removeAcademiaSession(selectedDay, ses.id)}
                            aria-label={`Remover ${ses.label}`}
                          >
                            <Trash2 size={13} strokeWidth={2} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                <form className={styles.stack} onSubmit={addAcademiaSession}>
                  <div className={styles.grid2}>
                    <Input
                      id="ses-label"
                      label="Rótulo da sessão"
                      placeholder="Ex.: Treino Manhã - Pernas"
                      value={sesLabel}
                      onChange={(e) => setSesLabel(e.target.value)}
                    />
                    <Select
                      id="ses-split"
                      label="Foco"
                      value={sesSplit}
                      onChange={(e) => setSesSplit(e.target.value)}
                    >
                      {WORKOUT_SPLITS.map((sp) => (
                        <option key={sp} value={sp}>
                          {sp}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className={styles.grid3}>
                    <Input
                      id="ses-time"
                      type="time"
                      label="Horário"
                      value={sesTime}
                      onChange={(e) => setSesTime(e.target.value)}
                    />
                    <Select
                      id="ses-slot"
                      label="Turno"
                      value={sesSlot}
                      onChange={(e) => setSesSlot(e.target.value as AcademiaSessionSlot)}
                    >
                      <option value="manha">Manhã</option>
                      <option value="tarde">Tarde</option>
                      <option value="noite">Noite</option>
                      <option value="livre">Livre</option>
                    </Select>
                    <Input
                      id="ses-pts"
                      type="number"
                      min={0}
                      max={10}
                      label="Pontos"
                      value={sesPoints}
                      onChange={(e) => setSesPoints(e.target.value)}
                    />
                  </div>
                  <div className={styles.chipRow}>
                    {(['mandatory', 'optional'] as ObligationLevel[]).map((ob) => (
                      <button
                        key={ob}
                        type="button"
                        className={`${styles.chip} ${sesObligation === ob ? styles.chipActive : ''}`}
                        onClick={() => setSesObligation(ob)}
                      >
                        {ob === 'mandatory' ? 'Obrigatório' : 'Opcional'}
                      </button>
                    ))}
                  </div>
                  <Button type="submit" variant="primary" size="sm" fullWidth disabled={saving}>
                    <Plus size={14} strokeWidth={2} aria-hidden="true" />
                    <span>Adicionar sessão em {WEEKDAYS[selectedDay]?.label}</span>
                  </Button>
                </form>
              </div>
            </Card>
          </div>
        ) : tab === 'avenca' ? (
          <Card compact>
            <div className={styles.stack}>
              <SectionHeader title="Turno da Manhã" />
              <div className={styles.grid3}>
                <Select
                  id="av-m-ob"
                  label="Regra"
                  value={rules.avenca.manhaObligation}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      avenca: { ...prev.avenca, manhaObligation: e.target.value as ObligationLevel },
                    }))
                  }
                >
                  <option value="mandatory">Obrigatório</option>
                  <option value="optional">Opcional</option>
                  <option value="off">Desativado</option>
                </Select>
                <Input
                  id="av-m-time"
                  type="time"
                  label="Horário"
                  value={rules.avenca.manhaTime}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      avenca: { ...prev.avenca, manhaTime: e.target.value },
                    }))
                  }
                />
                <Input
                  id="av-m-pts"
                  type="number"
                  min={0}
                  max={10}
                  label="Pontos"
                  value={String(rules.avenca.manhaPoints)}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      avenca: { ...prev.avenca, manhaPoints: Number(e.target.value) || 0 },
                    }))
                  }
                />
              </div>

              <SectionHeader title="Turno da Noite" />
              <div className={styles.grid3}>
                <Select
                  id="av-n-ob"
                  label="Regra"
                  value={rules.avenca.noiteObligation}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      avenca: { ...prev.avenca, noiteObligation: e.target.value as ObligationLevel },
                    }))
                  }
                >
                  <option value="mandatory">Obrigatório</option>
                  <option value="optional">Opcional</option>
                  <option value="off">Desativado</option>
                </Select>
                <Input
                  id="av-n-time"
                  type="time"
                  label="Horário"
                  value={rules.avenca.noiteTime}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      avenca: { ...prev.avenca, noiteTime: e.target.value },
                    }))
                  }
                />
                <Input
                  id="av-n-pts"
                  type="number"
                  min={0}
                  max={10}
                  label="Pontos"
                  value={String(rules.avenca.noitePoints)}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      avenca: { ...prev.avenca, noitePoints: Number(e.target.value) || 0 },
                    }))
                  }
                />
              </div>

              <Input
                id="av-rec-min"
                type="number"
                min={1}
                max={10}
                label="Passos mínimos em modo recuperação"
                value={String(rules.avenca.recoveryModeMinimumSteps)}
                onChange={(e) =>
                  setRules((prev) => ({
                    ...prev,
                    avenca: {
                      ...prev.avenca,
                      recoveryModeMinimumSteps: Number(e.target.value) || 1,
                    },
                  }))
                }
              />

              <Button
                variant="primary"
                fullWidth
                disabled={saving}
                onClick={() => void saveModule('avenca', rules.avenca)}
              >
                Salvar regras da Avenca
              </Button>
            </div>
          </Card>
        ) : tab === 'companero' ? (
          <div className={styles.stack}>
            <Card compact>
              <div className={styles.stack}>
                <SectionHeader title="Obrigações diárias" />
                <div className={styles.grid2}>
                  <Select
                    id="cp-w-ob"
                    label="Hidratação"
                    value={rules.companero.waterObligation}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        companero: {
                          ...prev.companero,
                          waterObligation: e.target.value as ObligationLevel,
                        },
                      }))
                    }
                  >
                    <option value="mandatory">Obrigatório</option>
                    <option value="optional">Opcional</option>
                    <option value="off">Desativado</option>
                  </Select>
                  <Input
                    id="cp-w-pts"
                    type="number"
                    min={0}
                    max={5}
                    label="Pontos água"
                    value={String(rules.companero.waterPoints)}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        companero: { ...prev.companero, waterPoints: Number(e.target.value) || 0 },
                      }))
                    }
                  />
                </div>
                <div className={styles.grid2}>
                  <Select
                    id="cp-p-ob"
                    label="Proteína"
                    value={rules.companero.proteinObligation}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        companero: {
                          ...prev.companero,
                          proteinObligation: e.target.value as ObligationLevel,
                        },
                      }))
                    }
                  >
                    <option value="mandatory">Obrigatório</option>
                    <option value="optional">Opcional</option>
                    <option value="off">Desativado</option>
                  </Select>
                  <Input
                    id="cp-p-pts"
                    type="number"
                    min={0}
                    max={5}
                    label="Pontos proteína"
                    value={String(rules.companero.proteinPoints)}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        companero: {
                          ...prev.companero,
                          proteinPoints: Number(e.target.value) || 0,
                        },
                      }))
                    }
                  />
                </div>
                <Toggle
                  checked={rules.companero.autoEnableBonusReserveOnWeekend}
                  onChange={(v) =>
                    setRules((prev) => ({
                      ...prev,
                      companero: { ...prev.companero, autoEnableBonusReserveOnWeekend: v },
                    }))
                  }
                  label="Liberar reserva bônus automaticamente no fim de semana"
                  description="Ativa margem extra leve aos sábados e domingos."
                />
              </div>
            </Card>

            {DAY_TYPES.map((dt) => {
              const target = rules.companero.dayTypeTargets[dt.key];
              return (
                <Card key={dt.key} compact>
                  <div className={styles.stack}>
                    <div>
                      <p className={styles.sessionTitle}>{dt.label}</p>
                      <p className={styles.note}>{dt.desc}</p>
                    </div>
                    <div className={styles.grid2}>
                      <Input
                        id={`cp-${dt.key}-kcal`}
                        type="number"
                        label="Meta base (kcal)"
                        value={String(target.dailyKcalBase)}
                        onChange={(e) =>
                          setRules((prev) => ({
                            ...prev,
                            companero: {
                              ...prev.companero,
                              dayTypeTargets: {
                                ...prev.companero.dayTypeTargets,
                                [dt.key]: {
                                  ...target,
                                  dailyKcalBase: Number(e.target.value) || 2000,
                                },
                              },
                            },
                          }))
                        }
                      />
                      <Input
                        id={`cp-${dt.key}-bonus`}
                        type="number"
                        label="Reserva bônus (kcal)"
                        value={String(target.bonusKcalReserve)}
                        onChange={(e) =>
                          setRules((prev) => ({
                            ...prev,
                            companero: {
                              ...prev.companero,
                              dayTypeTargets: {
                                ...prev.companero.dayTypeTargets,
                                [dt.key]: {
                                  ...target,
                                  bonusKcalReserve: Number(e.target.value) || 0,
                                },
                              },
                            },
                          }))
                        }
                      />
                      <Input
                        id={`cp-${dt.key}-prot`}
                        type="number"
                        label="Proteína (g)"
                        value={String(target.proteinGTarget)}
                        onChange={(e) =>
                          setRules((prev) => ({
                            ...prev,
                            companero: {
                              ...prev.companero,
                              dayTypeTargets: {
                                ...prev.companero.dayTypeTargets,
                                [dt.key]: {
                                  ...target,
                                  proteinGTarget: Number(e.target.value) || 100,
                                },
                              },
                            },
                          }))
                        }
                      />
                      <Input
                        id={`cp-${dt.key}-water`}
                        type="number"
                        label="Água (ml)"
                        value={String(target.waterMlTarget)}
                        onChange={(e) =>
                          setRules((prev) => ({
                            ...prev,
                            companero: {
                              ...prev.companero,
                              dayTypeTargets: {
                                ...prev.companero.dayTypeTargets,
                                [dt.key]: {
                                  ...target,
                                  waterMlTarget: Number(e.target.value) || 2000,
                                },
                              },
                            },
                          }))
                        }
                      />
                    </div>
                  </div>
                </Card>
              );
            })}

            <Button
              variant="primary"
              fullWidth
              disabled={saving}
              onClick={() => void saveModule('companero', rules.companero)}
            >
              Salvar regras do Compañero
            </Button>
          </div>
        ) : tab === 'leitura' ? (
          <Card compact>
            <div className={styles.stack}>
              <div className={styles.grid2}>
                <Select
                  id="rd-mode"
                  label="Modo de meta"
                  value={rules.leitura.mode}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      leitura: { ...prev.leitura, mode: e.target.value as 'daily' | 'weekly' },
                    }))
                  }
                >
                  <option value="weekly">Semanal</option>
                  <option value="daily">Diária</option>
                </Select>
                <Select
                  id="rd-ob"
                  label="Na ofensiva"
                  value={rules.leitura.obligation}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      leitura: { ...prev.leitura, obligation: e.target.value as ObligationLevel },
                    }))
                  }
                >
                  <option value="optional">Opcional</option>
                  <option value="mandatory">Obrigatório</option>
                  <option value="off">Desativado</option>
                </Select>
              </div>
              <div className={styles.grid3}>
                <Input
                  id="rd-ws"
                  type="number"
                  min={1}
                  max={14}
                  label="Sessões/semana"
                  value={String(rules.leitura.weeklySessionsTarget)}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      leitura: {
                        ...prev.leitura,
                        weeklySessionsTarget: Number(e.target.value) || 4,
                      },
                    }))
                  }
                />
                <Input
                  id="rd-wp"
                  type="number"
                  min={1}
                  max={2000}
                  label="Págs/semana"
                  value={String(rules.leitura.weeklyPagesTarget)}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      leitura: { ...prev.leitura, weeklyPagesTarget: Number(e.target.value) || 80 },
                    }))
                  }
                />
                <Input
                  id="rd-dm"
                  type="number"
                  min={5}
                  max={240}
                  label="Min/dia"
                  value={String(rules.leitura.dailyMinutesTarget)}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      leitura: { ...prev.leitura, dailyMinutesTarget: Number(e.target.value) || 20 },
                    }))
                  }
                />
              </div>
              <div className={styles.grid2}>
                <Input
                  id="rd-time"
                  type="time"
                  label="Horário preferido"
                  value={rules.leitura.preferredTime}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      leitura: { ...prev.leitura, preferredTime: e.target.value },
                    }))
                  }
                />
                <Input
                  id="rd-pts"
                  type="number"
                  min={0}
                  max={5}
                  label="Pontos"
                  value={String(rules.leitura.points)}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      leitura: { ...prev.leitura, points: Number(e.target.value) || 1 },
                    }))
                  }
                />
              </div>
              <Button
                variant="primary"
                fullWidth
                disabled={saving}
                onClick={() => void saveModule('leitura', rules.leitura)}
              >
                Salvar regras de Leitura
              </Button>
            </div>
          </Card>
        ) : (
          <Card compact>
            <div className={styles.stack}>
              <Select
                id="in-role"
                label="Papel da Inara na ofensiva"
                value={rules.inara.streakRole}
                onChange={(e) =>
                  setRules((prev) => ({
                    ...prev,
                    inara: {
                      ...prev.inara,
                      streakRole: e.target.value as 'bonus_only' | 'mandatory_when_due' | 'off',
                    },
                  }))
                }
              >
                <option value="bonus_only">Somente bônus (não cobra no piso)</option>
                <option value="mandatory_when_due">Obrigatório quando houver tarefa para hoje</option>
                <option value="off">Fora da ofensiva</option>
              </Select>
              <div className={styles.grid2}>
                <Input
                  id="in-pts"
                  type="number"
                  min={0}
                  max={5}
                  label="Pontos por tarefa"
                  value={String(rules.inara.pointsPerTask)}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      inara: { ...prev.inara, pointsPerTask: Number(e.target.value) || 1 },
                    }))
                  }
                />
                <Input
                  id="in-max"
                  type="number"
                  min={0}
                  max={10}
                  label="Teto diário (pts)"
                  value={String(rules.inara.maxDailyPoints)}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      inara: { ...prev.inara, maxDailyPoints: Number(e.target.value) || 2 },
                    }))
                  }
                />
              </div>
              <div>
                <span className={styles.fieldLabel}>
                  Cômodos visíveis na Home (nenhum selecionado = todos)
                </span>
                <div className={styles.chipRow}>
                  {INARA_AREAS.map((area) => {
                    const active = rules.inara.visibleAreasOnHome.includes(area.key);
                    return (
                      <button
                        key={area.key}
                        type="button"
                        className={`${styles.chip} ${active ? styles.chipActive : ''}`}
                        onClick={() => toggleInaraArea(area.key)}
                      >
                        {area.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Button
                variant="primary"
                fullWidth
                disabled={saving}
                onClick={() => void saveModule('inara', rules.inara)}
              >
                Salvar regras da Inara
              </Button>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
