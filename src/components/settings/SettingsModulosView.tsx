'use client';

import React, { useState } from 'react';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import { MODULE_REGISTRY } from '@/core/moduleRegistry';
import type { ModuleId } from '@/core/types';
import { PageHeader } from '@/components/shell/PageHeader';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './Settings.module.scss';

export function SettingsModulosView() {
  const { state, toggleModuleEnabled } = useHub();
  const { settingsMeta, saveUserSetting, authUser, isModuleAllowed } = useSession();
  const [feedback, setFeedback] = useState('');

  const locked =
    Boolean(settingsMeta['modules.enabled_map']?.lockedByAdmin) && authUser?.role !== 'admin';

  const permittedModules = MODULE_REGISTRY.filter((mod) => isModuleAllowed(mod.id));
  const hasRestrictedModules = permittedModules.length < MODULE_REGISTRY.length;

  async function handleToggle(moduleId: ModuleId) {
    if (locked) {
      setFeedback('Visibilidade de módulos travada pelo administrador.');
      return;
    }
    const nextMap = {
      ...state.settings.enabledModules,
      [moduleId]: !state.settings.enabledModules[moduleId],
    };
    toggleModuleEnabled(moduleId);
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
            <div key={mod.id} className={styles.toggleRowWrap}>
              <Toggle
                checked={state.settings.enabledModules[mod.id] !== false}
                disabled={locked}
                onChange={() => void handleToggle(mod.id)}
                label={mod.name}
                description={mod.description}
              />
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
