'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, CalendarDays, UserRound } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import { getEnabledModules } from '@/core/moduleRegistry';
import { DEFAULT_MODULE_ORDER } from '@/core/settings/catalog';
import { formatSaoPauloHhmm, getActiveTimeWindow } from '@/core/timeWindows';
import type { ModuleId } from '@/core/types';
import { ModuleIcon } from '@/components/shell/moduleIcons';
import { PageHeader } from '@/components/shell/PageHeader';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './AppsDirectoryView.module.scss';

export function AppsDirectoryView() {
  const { state } = useHub();
  const { settingsValues, timeWindows, saveUserSetting, isModuleAllowed, authUser } = useSession();
  const [feedback, setFeedback] = useState('');

  const highlightCurrent = settingsValues['modules.highlight_current_window'] !== false;
  const savedOrder = Array.isArray(settingsValues['modules.order'])
    ? (settingsValues['modules.order'] as ModuleId[])
    : DEFAULT_MODULE_ORDER;

  const currentWindow = useMemo(
    () => getActiveTimeWindow(timeWindows, formatSaoPauloHhmm(new Date())),
    [timeWindows]
  );

  const orderedEnabled = useMemo(() => {
    const enabled = getEnabledModules(state.settings.enabledModules).filter((mod) =>
      isModuleAllowed(mod.id)
    );
    const rank = (id: ModuleId) => {
      const idx = savedOrder.indexOf(id);
      return idx === -1 ? 999 : idx;
    };
    const byManual = [...enabled].sort((a, b) => rank(a.id) - rank(b.id));
    if (!highlightCurrent || !currentWindow) return byManual;
    const inNow = new Set<string>(currentWindow.moduleIds);
    return [...byManual].sort((a, b) => {
      const aNow = inNow.has(a.id) ? 0 : 1;
      const bNow = inNow.has(b.id) ? 0 : 1;
      if (aNow !== bNow) return aNow - bNow;
      return rank(a.id) - rank(b.id);
    });
  }, [state.settings.enabledModules, savedOrder, highlightCurrent, currentWindow, isModuleAllowed]);

  async function moveModule(index: number, delta: -1 | 1) {
    const nextList = orderedEnabled.map((m) => m.id);
    const target = index + delta;
    if (target < 0 || target >= nextList.length) return;
    [nextList[index], nextList[target]] = [nextList[target], nextList[index]];
    const res = await saveUserSetting('modules.order', nextList);
    if (!res.ok && res.error) {
      setFeedback(res.error);
      window.setTimeout(() => setFeedback(''), 2500);
    }
  }

  async function toggleHighlight(checked: boolean) {
    const res = await saveUserSetting('modules.highlight_current_window', checked);
    if (!res.ok && res.error) {
      setFeedback(res.error);
      window.setTimeout(() => setFeedback(''), 2500);
    }
  }

  return (
    <>
      <PageHeader title="Apps" subtitle="Diretório real dos módulos" />

      <div className={styles.page}>
        <Card compact>
          <Toggle
            checked={highlightCurrent}
            onChange={(v) => void toggleHighlight(v)}
            label="Destacar módulos do horário atual no topo"
            description={
              currentWindow
                ? `Janela ativa: ${currentWindow.name} (${currentWindow.startHhmm}–${currentWindow.endHhmm})`
                : 'Nenhuma janela ativa no momento'
            }
          />
        </Card>

        {feedback ? <p className={styles.note}>{feedback}</p> : null}

        <SectionHeader title="Módulos ativos" action={`${orderedEnabled.length} app(s)`} />

        {orderedEnabled.length === 0 ? (
          <EmptyState
            title="Nenhum módulo visível"
            description="Reative seus módulos em Ajustes > Módulos."
          />
        ) : (
          <div className={styles.list}>
            {orderedEnabled.map((mod, idx) => {
              const inCurrentWindow = Boolean(
                highlightCurrent && currentWindow?.moduleIds.includes(mod.id)
              );
              return (
                <div key={mod.id} className={styles.row}>
                  <Link href={mod.route} className={styles.linkMain}>
                    <span className={styles.iconBox}>
                      <ModuleIcon id={mod.id} />
                    </span>
                    <span className={styles.copy}>
                      <span className={styles.titleRow}>
                        <span className={styles.title}>{mod.name}</span>
                        {inCurrentWindow ? (
                          <span className={`${styles.tag} ${styles.tagNow}`}>Agora</span>
                        ) : null}
                        {mod.tier !== 'mvp' ? (
                          <span className={styles.tag}>
                            {mod.tier === 'bridge' ? 'Ponte' : 'Preview'}
                          </span>
                        ) : null}
                      </span>
                      <span className={styles.desc}>{mod.description}</span>
                    </span>
                  </Link>
                  <div className={styles.orderControls}>
                    <button
                      type="button"
                      className={styles.orderBtn}
                      disabled={idx === 0}
                      onClick={() => void moveModule(idx, -1)}
                      aria-label={`Subir ${mod.name}`}
                    >
                      <ArrowUp size={15} strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      className={styles.orderBtn}
                      disabled={idx === orderedEnabled.length - 1}
                      onClick={() => void moveModule(idx, 1)}
                      aria-label={`Descer ${mod.name}`}
                    >
                      <ArrowDown size={15} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <SectionHeader title="Ferramentas & acessos" />
        <div className={styles.list}>
          {isModuleAllowed('calendario') ? (
            <div className={styles.row}>
              <Link href="/calendario" className={styles.linkMain}>
                <span className={styles.iconBox}>
                  <CalendarDays size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className={styles.copy}>
                  <span className={styles.title}>Super Calendário</span>
                  <span className={styles.desc}>Mês, semana, agenda, rotinas recorrentes e .ics</span>
                </span>
              </Link>
            </div>
          ) : null}
          {authUser?.inHousehold ? (
            <div className={styles.row}>
              <Link href="/inara/morador" className={styles.linkMain}>
                <span className={styles.iconBox}>
                  <UserRound size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className={styles.copy}>
                  <span className={styles.title}>Visão Morador</span>
                  <span className={styles.desc}>Rota isolada (/inara/morador)</span>
                </span>
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
