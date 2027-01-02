'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, UserRound } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  HUB_MATURITY_LABELS,
  HUB_MODULES_REGISTRY,
} from '@/core/modules/registry';
import { DEFAULT_MODULE_ORDER } from '@/core/settings/catalog';
import { formatSaoPauloHhmm, getActiveTimeWindow } from '@/core/timeWindows';
import type { ModuleId } from '@/core/types';
import { ModuleIcon } from '@/components/shell/moduleIcons';
import { PageHeader } from '@/components/shell/PageHeader';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';
import styles from './AppsDirectoryView.module.scss';

const APP_TOGGLEABLE_KEYS = new Set<string>([
  'academia',
  'leitura',
  'companero',
  'avenca',
  'inara',
  'layers',
  'financas',
]);

export function AppsDirectoryView() {
  const { settingsValues, timeWindows, saveUserSetting, isModuleAllowed, authUser, authLoaded, refreshServerState } =
    useSession();
  const [feedback, setFeedback] = useState('');

  const highlightCurrent = settingsValues['modules.highlight_current_window'] !== false;
  const savedOrder = Array.isArray(settingsValues['modules.order'])
    ? (settingsValues['modules.order'] as ModuleId[])
    : DEFAULT_MODULE_ORDER;
  const enabledMap = useMemo(() => {
    const raw = settingsValues['modules.enabled_map'];
    return raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, boolean>)
      : {};
  }, [settingsValues]);

  const currentWindow = useMemo(
    () => getActiveTimeWindow(timeWindows, formatSaoPauloHhmm(new Date())),
    [timeWindows]
  );

  const orderedEnabled = useMemo(() => {
    const enabled = HUB_MODULES_REGISTRY.filter((mod) => {
      if (!APP_TOGGLEABLE_KEYS.has(mod.key)) return false;
      if (!isModuleAllowed(mod.key)) return false;
      if (mod.requiresHousehold && authUser && !authUser.inHousehold) return false;
      return enabledMap[mod.key] !== false;
    });
    const rank = (id: string) => {
      const idx = savedOrder.indexOf(id as ModuleId);
      return idx === -1 ? 999 : idx;
    };
    const byManual = [...enabled].sort((a, b) => rank(a.key) - rank(b.key));
    if (!highlightCurrent || !currentWindow) return byManual;
    const inNow = new Set<string>(currentWindow.moduleIds);
    return [...byManual].sort((a, b) => {
      const aNow = inNow.has(a.key) ? 0 : 1;
      const bNow = inNow.has(b.key) ? 0 : 1;
      if (aNow !== bNow) return aNow - bNow;
      return rank(a.key) - rank(b.key);
    });
  }, [
    enabledMap,
    savedOrder,
    highlightCurrent,
    currentWindow,
    isModuleAllowed,
    authUser,
  ]);

  const planningTools = useMemo(
    () =>
      HUB_MODULES_REGISTRY.filter(
        (mod) => mod.category === 'planning' && isModuleAllowed(mod.key)
      ),
    [isModuleAllowed]
  );

  async function moveModule(index: number, delta: -1 | 1) {
    const nextList = orderedEnabled.map((m) => m.key as ModuleId);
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

  if (!authLoaded) {
    return (
      <>
        <PageHeader title="Módulos" subtitle="Diretório central dos módulos" />
        <HubLoadingScreen
          variant="panel"
          label="Carregando apps..."
          onRetry={() => void refreshServerState()}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Módulos" subtitle="Diretório central dos módulos" />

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

        <SectionHeader title="Módulos ativos" action={`${orderedEnabled.length} módulo(s)`} />

        {orderedEnabled.length === 0 ? (
          <EmptyState
            title="Nenhum módulo visível"
            description="Reative seus módulos em Ajustes > Módulos."
          />
        ) : (
          <div className={styles.list}>
            {orderedEnabled.map((mod, idx) => {
              const inCurrentWindow = Boolean(
                highlightCurrent && currentWindow?.moduleIds.includes(mod.key as ModuleId)
              );
              return (
                <div key={mod.key} className={styles.row}>
                  <Link href={mod.route} className={styles.linkMain}>
                    <span className={styles.iconBox}>
                      <ModuleIcon id={mod.iconKey} />
                    </span>
                    <span className={styles.copy}>
                      <span className={styles.titleRow}>
                        <span className={styles.title}>{mod.label}</span>
                        {inCurrentWindow ? (
                          <span className={`${styles.tag} ${styles.tagNow}`}>Agora</span>
                        ) : null}
                        {mod.maturity !== 'core' ? (
                          <span className={styles.tag}>
                            {HUB_MATURITY_LABELS[mod.maturity]}
                          </span>
                        ) : null}
                      </span>
                      <span className={styles.desc}>{mod.shortDescription}</span>
                    </span>
                  </Link>
                  <div className={styles.orderControls}>
                    <button
                      type="button"
                      className={styles.orderBtn}
                      disabled={idx === 0}
                      onClick={() => void moveModule(idx, -1)}
                      aria-label={`Subir ${mod.label}`}
                    >
                      <ArrowUp size={15} strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      className={styles.orderBtn}
                      disabled={idx === orderedEnabled.length - 1}
                      onClick={() => void moveModule(idx, 1)}
                      aria-label={`Descer ${mod.label}`}
                    >
                      <ArrowDown size={15} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <SectionHeader title="Planejamento & acessos" />
        <div className={styles.list}>
          {planningTools.map((tool) => (
            <div key={tool.key} className={styles.row}>
              <Link href={tool.route} className={styles.linkMain}>
                <span className={styles.iconBox}>
                  <ModuleIcon id={tool.iconKey} />
                </span>
                <span className={styles.copy}>
                  <span className={styles.title}>{tool.label}</span>
                  <span className={styles.desc}>{tool.shortDescription}</span>
                </span>
              </Link>
            </div>
          ))}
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
