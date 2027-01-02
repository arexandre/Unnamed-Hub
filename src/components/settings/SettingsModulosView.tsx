'use client';

import React, { useState } from 'react';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import {
  HUB_MATURITY_LABELS,
  HUB_MODULES_REGISTRY,
} from '@/core/modules/registry';
import type { ModuleId } from '@/core/types';
import { PageHeader } from '@/components/shell/PageHeader';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './Settings.module.scss';

const TOGGLEABLE_MODULE_KEYS = new Set<string>([
  'academia',
  'leitura',
  'companero',
  'avenca',
  'inara',
  'layers',
  'financas',
]);

export function SettingsModulosView() {
  const { settingsValues, settingsMeta, saveUserSetting, authUser, isModuleAllowed } = useSession();
  const [feedback, setFeedback] = useState('');

  const locked =
    Boolean(settingsMeta['modules.enabled_map']?.lockedByAdmin) && authUser?.role !== 'admin';

  const rawEnabledMap = settingsValues['modules.enabled_map'];
  const enabledMap: Record<string, boolean> =
    rawEnabledMap && typeof rawEnabledMap === 'object' && !Array.isArray(rawEnabledMap)
      ? (rawEnabledMap as Record<string, boolean>)
      : {};

  const toggleableRegistry = HUB_MODULES_REGISTRY.filter((mod) =>
    TOGGLEABLE_MODULE_KEYS.has(mod.key)
  );
  const permittedModules = toggleableRegistry.filter((mod) => isModuleAllowed(mod.key));
  const hasRestrictedModules = permittedModules.length < toggleableRegistry.length;

  async function handleToggle(moduleId: ModuleId) {
    if (locked) {
      setFeedback('Visibilidade de módulos travada pelo administrador.');
      return;
    }
    const nextMap = {
      ...enabledMap,
      [moduleId]: enabledMap[moduleId] === false,
    };
    const res = await saveUserSetting('modules.enabled_map', nextMap);
    if (!res.ok && res.error) {
      setFeedback(res.error);
      window.setTimeout(() => setFeedback(''), 2500);
    }
  }

  return (
    <>
      <PageHeader
        title="Módulos"
        subtitle="Ocultar não apaga seus dados"
        backHref="/ajustes"
      />
      <div className={styles.page}>
        {feedback ? <p className={styles.feedback}>{feedback}</p> : null}
        {locked ? (
          <p className={`${styles.feedback} ${styles.toneShield}`}>
            Esta lista está travada pelo administrador (locked_by_admin).
          </p>
        ) : null}
        {hasRestrictedModules ? (
          <p className={styles.feedback}>
            Alguns módulos foram desabilitados para sua conta pelo administrador e não aparecem aqui.
          </p>
        ) : null}

        <SectionHeader title="Módulos liberados para sua conta" />
        <Card compact>
          {permittedModules.map((mod) => (
            <div key={mod.key} className={styles.toggleRowWrap}>
              <Toggle
                checked={enabledMap[mod.key] !== false}
                disabled={locked}
                onChange={() => void handleToggle(mod.key as ModuleId)}
                label={
                  mod.maturity === 'core'
                    ? mod.label
                    : `${mod.label} (${HUB_MATURITY_LABELS[mod.maturity]})`
                }
                description={mod.shortDescription}
              />
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
