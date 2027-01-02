'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  HUB_MATURITY_LABELS,
  HUB_MODULES_REGISTRY,
} from '@/core/modules/registry';
import type { ModuleId } from '@/core/types';
import { ModuleBrandLogo } from '@/components/shell/moduleIcons';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './SettingsModulos.module.scss';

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
  const { settingsValues, authUser, isModuleAllowed, refreshServerState } = useSession();
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'err'>('ok');
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const isAdmin = authUser?.role === 'admin';

  const rawEnabledMap = settingsValues['modules.enabled_map'];
  const enabledMap: Record<string, boolean> =
    rawEnabledMap && typeof rawEnabledMap === 'object' && !Array.isArray(rawEnabledMap)
      ? (rawEnabledMap as Record<string, boolean>)
      : {};

  const toggleableRegistry = HUB_MODULES_REGISTRY.filter((mod) =>
    TOGGLEABLE_MODULE_KEYS.has(mod.key)
  );

  const permittedModules = HUB_MODULES_REGISTRY.filter((mod) => {
    if (!isModuleAllowed(mod.key)) return false;
    if (mod.requiresHousehold && authUser && !authUser.inHousehold) return false;
    return true;
  });

  async function handleAdminGlobalToggle(moduleId: ModuleId) {
    if (!isAdmin || savingKey) return;
    setSavingKey(moduleId);
    setFeedback('');
    try {
      const nextMap = {
        ...enabledMap,
        [moduleId]: enabledMap[moduleId] === false,
      };
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          layer: 'admin_global',
          key: 'modules.enabled_map',
          value: nextMap,
          lockedByAdmin: false,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedbackTone('err');
        setFeedback(json.error ?? 'Não foi possível atualizar os módulos ativos.');
        return;
      }
      await refreshServerState();
      setFeedbackTone('ok');
      setFeedback('Status global do módulo atualizado.');
      window.setTimeout(() => setFeedback(''), 2500);
    } catch {
      setFeedbackTone('err');
      setFeedback('Sem conexão ao salvar status global.');
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Módulos"
        subtitle={
          isAdmin
            ? 'Controle global de módulos ativos na plataforma'
            : 'Configure regras, horários e preferências de cada módulo'
        }
        backHref={isAdmin ? '/ajustes/admin' : '/ajustes'}
      />

      <div className={styles.page}>
        {feedback ? (
          <p
            className={`${styles.feedback} ${
              feedbackTone === 'ok' ? styles.feedbackOk : styles.feedbackErr
            }`}
          >
            {feedback}
          </p>
        ) : null}

        {isAdmin ? (
          <>
            <SectionHeader title="Módulos ativos" action="Somente admin" />
            <Card compact>
              {toggleableRegistry.map((mod) => (
                <div key={mod.key} className={styles.toggleRowWrap}>
                  <Toggle
                    checked={enabledMap[mod.key] !== false}
                    disabled={savingKey === mod.key}
                    onChange={() => void handleAdminGlobalToggle(mod.key as ModuleId)}
                    label={
                      mod.maturity === 'awaiting_port'
                        ? `${mod.label} (${HUB_MATURITY_LABELS[mod.maturity]})`
                        : mod.label
                    }
                    description={mod.shortDescription}
                  />
                </div>
              ))}
            </Card>
            <div className={styles.linksRow}>
              <Link href="/ajustes/admin">
                <Button size="sm" variant="secondary">
                  Gerenciar permissões por usuário
                </Button>
              </Link>
            </div>
          </>
        ) : (
          <>
            <SectionHeader
              title="Configurações por módulo"
              action={`${permittedModules.length} ${permittedModules.length === 1 ? 'módulo' : 'módulos'}`}
            />
            {permittedModules.length === 0 ? (
              <EmptyState
                title="Nenhum módulo liberado"
                description="Quando novos módulos estiverem liberados para sua conta, você poderá configurá-los aqui."
              />
            ) : (
              <div className={styles.grid}>
                {permittedModules.map((mod) => (
                  <Link
                    key={mod.key}
                    href={mod.settingsRoute}
                    className={styles.modCard}
                    data-module-accent={mod.accentToken}
                  >
                    <div className={styles.modCardLeft}>
                      <span className={styles.logoBox} aria-hidden="true">
                        <ModuleBrandLogo logoKey={mod.logoIconKey} size={20} />
                      </span>
                      <div className={styles.copy}>
                        <div className={styles.titleRow}>
                          <span className={styles.title}>{mod.label}</span>
                          {mod.maturity === 'awaiting_port' ? (
                            <span className={styles.soonTag}>
                              {HUB_MATURITY_LABELS[mod.maturity]}
                            </span>
                          ) : null}
                        </div>
                        <span className={styles.desc}>{mod.shortDescription}</span>
                      </div>
                    </div>
                    <ChevronRight size={17} strokeWidth={1.75} className={styles.chevron} />
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
