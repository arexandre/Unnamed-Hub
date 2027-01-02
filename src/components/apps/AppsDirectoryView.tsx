'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Settings2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  HUB_CATEGORY_LABELS,
  HUB_MATURITY_LABELS,
  HUB_MODULES_REGISTRY,
  type HubModuleCategory,
  type HubModuleRegistryEntry,
} from '@/core/modules/registry';
import { DEFAULT_MODULE_ORDER } from '@/core/settings/catalog';
import { formatSaoPauloHhmm, getActiveTimeWindow } from '@/core/timeWindows';
import type { ModuleId } from '@/core/types';
import { ModuleIcon } from '@/components/shell/moduleIcons';
import { PageHeader } from '@/components/shell/PageHeader';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './AppsDirectoryView.module.scss';

const CATEGORY_ORDER: readonly HubModuleCategory[] = ['habits', 'life', 'study', 'planning'];

const REORDERABLE_KEYS = new Set<string>([
  'academia',
  'leitura',
  'companero',
  'avenca',
  'inara',
  'layers',
  'financas',
]);

export function AppsDirectoryView() {
  const {
    settingsValues,
    timeWindows,
    saveUserSetting,
    isModuleAllowed,
    authUser,
    authLoaded,
    refreshServerState,
  } = useSession();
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

  const visibleModules = useMemo(() => {
    return HUB_MODULES_REGISTRY.filter((mod) => {
      if (mod.key === 'calendario') return false;
      if (!isModuleAllowed(mod.key)) return false;
      if (mod.requiresHousehold && authUser && !authUser.inHousehold) return false;
      if (REORDERABLE_KEYS.has(mod.key) && enabledMap[mod.key] === false) return false;
      return true;
    });
  }, [authUser, enabledMap, isModuleAllowed]);

  const reorderableOrder = useMemo(() => {
    const items = visibleModules.filter((mod) => REORDERABLE_KEYS.has(mod.key));
    const rank = (id: string) => {
      const idx = savedOrder.indexOf(id as ModuleId);
      return idx === -1 ? 999 : idx;
    };
    return [...items].sort((a, b) => rank(a.key) - rank(b.key));
  }, [savedOrder, visibleModules]);

  const groupedCategories = useMemo(() => {
    const rank = (id: string) => {
      const idx = savedOrder.indexOf(id as ModuleId);
      return idx === -1 ? 999 : idx;
    };
    const inNow = new Set<string>(highlightCurrent && currentWindow ? currentWindow.moduleIds : []);

    return CATEGORY_ORDER.map((cat) => {
      const list = visibleModules
        .filter((mod) => mod.category === cat)
        .sort((a, b) => {
          const aNow = inNow.has(a.key) ? 0 : 1;
          const bNow = inNow.has(b.key) ? 0 : 1;
          if (aNow !== bNow) return aNow - bNow;
          return rank(a.key) - rank(b.key);
        });
      return {
        category: cat,
        label: HUB_CATEGORY_LABELS[cat],
        modules: list,
      };
    }).filter((group) => group.modules.length > 0);
  }, [currentWindow, highlightCurrent, savedOrder, visibleModules]);

  async function moveModule(moduleKey: string, delta: -1 | 1) {
    const nextList = reorderableOrder.map((m) => m.key as ModuleId);
    const index = nextList.indexOf(moduleKey as ModuleId);
    if (index === -1) return;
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
        <PageHeader title="Módulos" subtitle="Seus espaços organizados por categoria" />
        <HubLoadingScreen
          variant="panel"
          label="Carregando módulos..."
          onRetry={() => void refreshServerState()}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Módulos" subtitle="Seus espaços organizados por categoria" />

      <div className={styles.page}>
        <Card compact>
          <Toggle
            checked={highlightCurrent}
            onChange={(v) => void toggleHighlight(v)}
            label="Destacar módulos do seu horário"
            description={
              currentWindow
                ? `Horário atual: ${currentWindow.name} (${currentWindow.startHhmm}–${currentWindow.endHhmm})`
                : 'Nenhuma faixa de horário ativa agora'
            }
          />
        </Card>

        {feedback ? <p className={styles.note}>{feedback}</p> : null}

        {groupedCategories.length === 0 ? (
          <EmptyState
            title="Nenhum módulo liberado"
            description="Nenhum módulo liberado para sua conta no momento."
          />
        ) : (
          groupedCategories.map((group) => (
            <section key={group.category} className={styles.groupSection} aria-label={group.label}>
              <SectionHeader
                title={group.label}
                action={`${group.modules.length} ${group.modules.length === 1 ? 'módulo' : 'módulos'}`}
              />
              <div className={styles.grid}>
                {group.modules.map((mod: HubModuleRegistryEntry) => {
                  const inCurrentWindow = Boolean(
                    highlightCurrent && currentWindow?.moduleIds.includes(mod.key as ModuleId)
                  );
                  const isReorderable = REORDERABLE_KEYS.has(mod.key);
                  const orderIdx = isReorderable
                    ? reorderableOrder.findIndex((m) => m.key === mod.key)
                    : -1;

                  return (
                    <article
                      key={mod.key}
                      className={styles.card}
                      data-module-accent={mod.accentToken}
                    >
                      <Link href={mod.route} className={styles.linkMain}>
                        <span className={styles.iconBox}>
                          <ModuleIcon id={mod.iconKey} size={20} />
                        </span>
                        <span className={styles.copy}>
                          <span className={styles.titleRow}>
                            <span className={styles.title}>{mod.label}</span>
                            {mod.maturity === 'awaiting_port' ? (
                              <span className={styles.soonBadge}>
                                {HUB_MATURITY_LABELS[mod.maturity]}
                              </span>
                            ) : null}
                          </span>
                          {inCurrentWindow ? (
                            <span className={styles.windowHint}>
                              <span className={styles.windowDot} aria-hidden="true" />
                              No seu horário
                            </span>
                          ) : null}
                          <span className={styles.desc}>{mod.shortDescription}</span>
                        </span>
                      </Link>

                      <div className={styles.cardActions}>
                        <Link
                          href={mod.settingsRoute}
                          className={styles.actionBtn}
                          aria-label={`Configurar ${mod.label}`}
                          title={`Configurar ${mod.label}`}
                        >
                          <Settings2 size={15} strokeWidth={1.75} />
                        </Link>
                        {isReorderable && reorderableOrder.length > 1 ? (
                          <>
                            <button
                              type="button"
                              className={styles.actionBtn}
                              disabled={orderIdx <= 0}
                              onClick={() => void moveModule(mod.key, -1)}
                              aria-label={`Subir ${mod.label}`}
                              title={`Subir ${mod.label}`}
                            >
                              <ArrowUp size={14} strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              className={styles.actionBtn}
                              disabled={orderIdx === -1 || orderIdx >= reorderableOrder.length - 1}
                              onClick={() => void moveModule(mod.key, 1)}
                              aria-label={`Descer ${mod.label}`}
                              title={`Descer ${mod.label}`}
                            >
                              <ArrowDown size={14} strokeWidth={1.75} />
                            </button>
                          </>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </>
  );
}
