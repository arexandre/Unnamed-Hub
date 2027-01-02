'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/core/SessionProvider';
import {
  DEFAULT_STREAK_RULES,
  type StreakRulesConfig,
} from '@/core/rules/moduleRules';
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
  const { settingsValues, settingsMeta, saveUserSetting, refreshProgress, authUser } = useSession();
  const [rules, setRules] = useState<StreakRulesConfig>(DEFAULT_STREAK_RULES);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'alert'>('ok');

  useEffect(() => {
    fetch('/api/rules', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; streakRules?: StreakRulesConfig } | null) => {
        if (data?.ok && data.streakRules) setRules(data.streakRules);
      })
      .catch(() => undefined);
  }, []);

  function showMsg(msg: string, tone: 'ok' | 'alert' = 'ok') {
    setFeedback(msg);
    setFeedbackTone(tone);
    window.setTimeout(() => setFeedback(''), 3000);
  }

  async function handleSaveRules(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const floor = Math.max(1, Math.min(30, Number(rules.floorPoints) || 3));
      const ideal = Math.max(floor, Math.min(40, Number(rules.idealPoints) || 7));
      const res = await fetch('/api/rules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streakRules: {
            ...rules,
            floorPoints: floor,
            idealPoints: ideal,
          },
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        streakRules?: StreakRulesConfig;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        showMsg(json.error ?? 'Erro ao salvar regras da ofensiva.', 'alert');
        return;
      }
      if (json.streakRules) setRules(json.streakRules);
      void refreshProgress();
      showMsg('Regras da ofensiva e bônus salvas no D1.');
    } catch {
      showMsg('Sem conexão com o servidor.', 'alert');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(key: string, checked: boolean) {
    const res = await saveUserSetting(key, checked);
    if (!res.ok && res.error) showMsg(res.error, 'alert');
  }

  return (
    <>
      <PageHeader
        title="Ofensiva, Piso & Bônus"
        subtitle="3 camadas: obrigatórios, piso mínimo, Dia Estrela e bônus"
        backHref="/ajustes"
        right={
          <Link href="/ajustes/regras" className={styles.inlineLink}>
            Regras dos módulos
          </Link>
        }
      />
      <div className={`${styles.page} ${styles.pageReading}`}>
        {feedback ? (
          <p className={`${styles.feedback} ${feedbackTone === 'alert' ? styles.toneAlert : styles.toneOk}`}>
            {feedback}
          </p>
        ) : null}

        <form className={styles.sectionCard} onSubmit={(e) => void handleSaveRules(e)}>
          <SectionHeader title="Piso Mínimo e Média Ideal (Dia Estrela)" />
          <Card compact>
            <div className={styles.sectionCard}>
              <div className={styles.kvGrid}>
                <Input
                  id="off-floor"
                  type="number"
                  min={1}
                  max={30}
                  label="Piso mínimo (pts)"
                  value={String(rules.floorPoints)}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, floorPoints: Number(e.target.value) || 1 }))
                  }
                />
                <Input
                  id="off-ideal"
                  type="number"
                  min={1}
                  max={40}
                  label="Média ideal · Dia Estrela (pts)"
                  value={String(rules.idealPoints)}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, idealPoints: Number(e.target.value) || 1 }))
                  }
                />
              </div>

              <Toggle
                checked={rules.requireMandatoryForFloor}
                onChange={(v) => setRules((r) => ({ ...r, requireMandatoryForFloor: v }))}
                label="Exigir obrigatórios para acender ofensiva"
                description="Quando ativo, o dia só conta como piso se todos os itens obrigatórios forem concluídos."
              />
            </div>
          </Card>

          <SectionHeader title="Escudos Automáticos" />
          <Card compact>
            <div className={styles.sectionCard}>
              <Toggle
                checked={rules.bonusShieldEnabled}
                onChange={(v) => setRules((r) => ({ ...r, bonusShieldEnabled: v }))}
                label="Ganhar escudo a cada N Dias Estrela"
                description="Dias em que você bate a Média Ideal acumulam progresso para um escudo."
              />
              <div className={styles.kvGrid}>
                <Input
                  id="off-shield-days"
                  type="number"
                  min={2}
                  max={30}
                  label="Dias Estrela por escudo"
                  disabled={!rules.bonusShieldEnabled}
                  value={String(rules.bonusIdealDaysForShield)}
                  onChange={(e) =>
                    setRules((r) => ({
                      ...r,
                      bonusIdealDaysForShield: Number(e.target.value) || 5,
                    }))
                  }
                />
                <Input
                  id="off-shield-max"
                  type="number"
                  min={1}
                  max={10}
                  label="Teto de escudos"
                  value={String(rules.maxShields)}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, maxShields: Number(e.target.value) || 3 }))
                  }
                />
              </div>
            </div>
          </Card>

          <SectionHeader title="Recompensa Pessoal" />
          <Card compact>
            <div className={styles.sectionCard}>
              <Toggle
                checked={rules.customRewardEnabled}
                onChange={(v) => setRules((r) => ({ ...r, customRewardEnabled: v }))}
                label="Ativar recompensa pessoal"
                description={`Resgatadas até agora: ${rules.customRewardRedeemedCount}x`}
              />
              <Input
                id="off-reward-title"
                label="O que você ganha"
                placeholder="Ex.: Jantar especial, livro novo, café da manhã fora"
                disabled={!rules.customRewardEnabled}
                value={rules.customRewardTitle}
                onChange={(e) =>
                  setRules((r) => ({ ...r, customRewardTitle: e.target.value.slice(0, 80) }))
                }
              />
              <Input
                id="off-reward-days"
                type="number"
                min={1}
                max={90}
                label="Dias Estrela necessários para resgatar"
                disabled={!rules.customRewardEnabled}
                value={String(rules.customRewardTargetDays)}
                onChange={(e) =>
                  setRules((r) => ({
                    ...r,
                    customRewardTargetDays: Number(e.target.value) || 7,
                  }))
                }
              />
              <Button type="submit" variant="primary" fullWidth disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar ofensiva e bônus'}
              </Button>
            </div>
          </Card>
        </form>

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
