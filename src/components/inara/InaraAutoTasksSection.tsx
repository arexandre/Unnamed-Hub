'use client';

import React, { useState } from 'react';
import { CloudRain, Play, Plus, Repeat, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  AUTO_TASK_TEMPLATES,
  evaluateAutoTaskWeatherWarning,
  type AutoTaskWeatherSensitivity,
  type InaraAutoTaskRule,
} from '@/core/inara/autoTasks';
import styles from './InaraWorkspace.module.scss';

const DOW_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function InaraAutoTasksSection({
  rules,
  rainProbabilityPct = 0,
  weatherCity = 'Araguari',
  onChanged,
  onNotify,
}: {
  rules: InaraAutoTaskRule[];
  rainProbabilityPct?: number;
  weatherCity?: string;
  onChanged: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const [title, setTitle] = useState('');
  const [area, setArea] = useState('geral');
  const [dueTime, setDueTime] = useState('09:00');
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [priority, setPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [weatherSensitive, setWeatherSensitive] = useState<AutoTaskWeatherSensitivity>('none');
  const [busy, setBusy] = useState(false);

  function toggleDay(day: number) {
    setDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day].sort()
    );
  }

  async function addFromTemplate(templateKey: string) {
    setBusy(true);
    try {
      const res = await fetch('/api/inara/auto-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateKey }),
      });
      if (res.ok) {
        onNotify('Rotina automática adicionada!');
        onChanged();
      } else {
        onNotify('Não foi possível adicionar o modelo.', 'err');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/inara/auto-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          area,
          daysOfWeek: days,
          dueTime: dueTime || null,
          priority,
          weatherSensitive,
          isActive: true,
        }),
      });
      if (res.ok) {
        setTitle('');
        onNotify('Regra de tarefa automática criada!');
        onChanged();
      } else {
        onNotify('Erro ao criar tarefa automática.', 'err');
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleRuleActive(rule: InaraAutoTaskRule) {
    const res = await fetch('/api/inara/auto-tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: rule.id, isActive: !rule.isActive }),
    });
    if (res.ok) {
      onChanged();
    }
  }

  async function deleteRule(id: string) {
    const res = await fetch(`/api/inara/auto-tasks?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      onNotify('Rotina removida.');
      onChanged();
    }
  }

  async function materializeNow() {
    setBusy(true);
    try {
      const res = await fetch('/api/inara/auto-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'materialize' }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        createdCount?: number;
      };
      if (res.ok && json.ok) {
        onNotify(
          json.createdCount && json.createdCount > 0
            ? `${json.createdCount} tarefa(s) automática(s) criada(s) para hoje!`
            : 'Todas as tarefas automáticas de hoje já estão em dia.'
        );
        onChanged();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.sectionCard}>
      <h2 className={styles.sectionTitle}>
        <span>
          <Repeat size={16} aria-hidden="true" /> Rotinas & Tarefas Automáticas
        </span>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void materializeNow()}>
          <Play size={13} aria-hidden="true" />
          <span>Gerar pendentes de hoje</span>
        </Button>
      </h2>

      <p className={styles.subtitle}>
        Tarefas criadas automaticamente nos dias escolhidos e distribuídas de forma justa. Clima
        atual ({weatherCity}): chance de chuva {rainProbabilityPct}%.
      </p>

      <div>
        <span className={styles.fieldLabel}>Modelos prontos em 1 clique</span>
        <div className={styles.chipRow}>
          {AUTO_TASK_TEMPLATES.map((tpl) => (
            <button
              key={tpl.templateKey}
              type="button"
              className={styles.miniBtn}
              disabled={busy}
              onClick={() => void addFromTemplate(tpl.templateKey)}
            >
              <Plus size={12} aria-hidden="true" /> {tpl.title}
            </button>
          ))}
        </div>
      </div>

      <form className={styles.formRow} onSubmit={(e) => void handleCreate(e)}>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Nova tarefa recorrente</label>
          <input
            className={styles.input}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Passar pano na sala"
            required
          />
        </div>
        <div className={styles.field} style={{ maxWidth: 130 }}>
          <label className={styles.fieldLabel}>Cômodo / Área</label>
          <select className={styles.select} value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="geral">Geral</option>
            <option value="cozinha">Cozinha</option>
            <option value="lavanderia">Lavanderia</option>
            <option value="banheiro">Banheiro</option>
            <option value="quarto">Quarto</option>
            <option value="pets">Pets</option>
            <option value="area_externa">Área externa</option>
          </select>
        </div>
        <div className={styles.field} style={{ maxWidth: 110 }}>
          <label className={styles.fieldLabel}>Horário</label>
          <input
            className={styles.input}
            type="time"
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
          />
        </div>
        <div className={styles.field} style={{ maxWidth: 165 }}>
          <label className={styles.fieldLabel}>Sensibilidade ao clima</label>
          <select
            className={styles.select}
            value={weatherSensitive}
            onChange={(e) => setWeatherSensitive(e.target.value as AutoTaskWeatherSensitivity)}
          >
            <option value="none">Independe do clima</option>
            <option value="avoid_rain">Evitar chuva (ex.: roupas)</option>
            <option value="rain_alert">Aviso de chuva (ex.: plantas)</option>
          </select>
        </div>
        <div className={styles.field} style={{ maxWidth: 120 }}>
          <label className={styles.fieldLabel}>Prioridade</label>
          <select
            className={styles.select}
            value={priority}
            onChange={(e) => setPriority(e.target.value as 'low' | 'normal' | 'high')}
          >
            <option value="high">Alta</option>
            <option value="normal">Normal</option>
            <option value="low">Baixa</option>
          </select>
        </div>
        <div className={styles.field} style={{ minWidth: '100%' }}>
          <span className={styles.fieldLabel}>Dias da semana</span>
          <div className={styles.chipRow}>
            {DOW_LABELS.map((lbl, idx) => (
              <button
                key={lbl}
                type="button"
                className={`${styles.miniBtn} ${days.includes(idx) ? styles.miniBtnPrimary : ''}`}
                onClick={() => toggleDay(idx)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <Button type="submit" size="sm" disabled={busy}>
          Criar rotina
        </Button>
      </form>

      {rules.length === 0 ? (
        <p className={styles.subtitle}>
          Nenhuma tarefa automática configurada ainda. Toque em um modelo acima para começar.
        </p>
      ) : (
        <div className={styles.stackList}>
          {rules.map((r) => {
            const rainWarn = evaluateAutoTaskWeatherWarning({
              weatherSensitive: r.weatherSensitive,
              precipitationProbabilityPct: rainProbabilityPct,
            });
            return (
              <div key={r.id} className={styles.listItemCol}>
                <div className={styles.listItemRow}>
                  <div>
                    <strong>{r.title}</strong>
                    <div className={styles.subtitle}>
                      {r.daysOfWeek.map((d) => DOW_LABELS[d]).join(', ')}
                      {r.dueTime ? ` · ${r.dueTime}` : ''} · {r.area} ·{' '}
                      {r.isActive ? 'Ativa' : 'Pausada'}
                    </div>
                  </div>
                  <div className={styles.inlineActions}>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      onClick={() => void toggleRuleActive(r)}
                    >
                      {r.isActive ? 'Pausar' : 'Ativar'}
                    </button>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      aria-label={`Remover ${r.title}`}
                      onClick={() => void deleteRule(r.id)}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {rainWarn && r.isActive ? (
                  <div className={styles.weatherAlert}>
                    <CloudRain size={14} aria-hidden="true" />
                    <span>{rainWarn}</span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
