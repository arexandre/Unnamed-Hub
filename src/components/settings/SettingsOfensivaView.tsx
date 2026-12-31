'use client';

import React, { useState } from 'react';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './Settings.module.scss';

const GAMIFICATION_TOGGLES = [
  {
    key: 'gamification.xp_levels_enabled',
    label: 'XP e Níveis',
    description: 'Progressão pessoal por pontos e níveis.',
  },
  {
    key: 'gamification.achievements_enabled',
    label: 'Conquistas',
    description: 'Exibir e acompanhar conquistas desbloqueáveis.',
  },
  {
    key: 'gamification.ai_missions_enabled',
    label: 'Missões da IA',
    description: 'Permitir sugestões de missões na Central da IA.',
  },
  {
    key: 'gamification.household_scoreboard_enabled',
    label: 'Placar da Casa',
    description: 'Mostrar comparativo leve de tarefas da casa.',
  },
];

export function SettingsOfensivaView() {
  const { state, updateStreakThresholds } = useHub();
  const { settingsValues, settingsMeta, saveUserSetting, authUser } = useSession();

  const [floorInput, setFloorInput] = useState(
    String(settingsValues['streak.daily_floor'] ?? state.settings.dailyFloor)
  );
  const [fullInput, setFullInput] = useState(
    String(settingsValues['streak.daily_full_goal'] ?? state.settings.dailyFullGoal)
  );
  const [feedback, setFeedback] = useState('');

  function showMsg(msg: string) {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 2500);
  }

  async function handleSaveThresholds(e: React.FormEvent) {
    e.preventDefault();
    const f = Math.max(1, Number(floorInput) || 4);
    const full = Math.max(f, Number(fullInput) || 7);
    updateStreakThresholds(f, full);
    const r1 = await saveUserSetting('streak.daily_floor', f);
    const r2 = await saveUserSetting('streak.daily_full_goal', full);
    showMsg(r1.ok && r2.ok ? 'Parâmetros salvos.' : r1.error ?? r2.error ?? 'Erro ao salvar.');
  }

  async function handleToggle(key: string, checked: boolean) {
    const res = await saveUserSetting(key, checked);
    if (!res.ok && res.error) showMsg(res.error);
  }

  return (
    <>
      <PageHeader
        title="Ofensiva e Gamificação"
        subtitle="Piso diário, escudos e toggles"
        backHref="/ajustes"
      />
      <div className={styles.page}>
        {feedback ? <p className={`${styles.feedback} ${styles.toneOk}`}>{feedback}</p> : null}

        <SectionHeader title="Parâmetros da ofensiva" />
        <Card compact>
          <form className={styles.sectionCard} onSubmit={handleSaveThresholds}>
            <div className={styles.kvGrid}>
              <Input
                id="off-floor"
                type="number"
                min={1}
                max={12}
                label="Piso diário (pts)"
                value={floorInput}
                onChange={(e) => setFloorInput(e.target.value)}
              />
              <Input
                id="off-full"
                type="number"
                min={1}
                max={15}
                label="Dia completo (pts)"
                value={fullInput}
                onChange={(e) => setFullInput(e.target.value)}
              />
            </div>
            <Button type="submit" variant="primary" size="sm" fullWidth>
              Salvar parâmetros
            </Button>
          </form>
        </Card>

        <SectionHeader title="Camadas de gamificação" />
        <Card compact>
          {GAMIFICATION_TOGGLES.map((item) => {
            const locked =
              Boolean(settingsMeta[item.key]?.lockedByAdmin) && authUser?.role !== 'admin';
            const checked = Boolean(settingsValues[item.key]);
            return (
              <div key={item.key} className={styles.toggleRowWrap}>
                <Toggle
                  checked={checked}
                  disabled={locked}
                  onChange={(v) => void handleToggle(item.key, v)}
                  label={item.label}
                  description={item.description}
                />
                {locked ? <span className={styles.lockTag}>Travado pelo Admin</span> : null}
              </div>
            );
          })}
        </Card>
      </div>
    </>
  );
}
