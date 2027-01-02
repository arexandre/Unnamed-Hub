'use client';

import React from 'react';
import Link from 'next/link';
import type { PermissionModuleKey } from '@/core/auth/policies';
import { useSession } from '@/core/SessionProvider';
import { HUB_MODULE_MAP } from '@/core/modules/registry';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { PageHeader } from './PageHeader';

const LEGACY_TOGGLEABLE_KEYS = new Set<string>([
  'academia',
  'leitura',
  'companero',
  'avenca',
  'inara',
  'layers',
  'financas',
]);

export function ModuleGuard({
  moduleId,
  children,
}: {
  moduleId: PermissionModuleKey;
  children: React.ReactNode;
}) {
  const { isModuleAllowed, authUser, settingsValues } = useSession();

  const meta = HUB_MODULE_MAP[moduleId];
  const modName = meta?.label ?? moduleId;

  if (!isModuleAllowed(moduleId)) {
    return (
      <>
        <PageHeader title={modName} subtitle="Acesso desabilitado" backHref="/" />
        <div style={{ padding: 'var(--space-4)' }}>
          <EmptyState
            title={`${modName} não está liberado para sua conta`}
            description="Este módulo foi desabilitado pelo administrador. Solicite a liberação para acessá-lo."
            action={
              <Link href="/">
                <Button variant="primary">Voltar para o início</Button>
              </Link>
            }
          />
        </div>
      </>
    );
  }

  if (meta?.requiresHousehold && authUser && !authUser.inHousehold) {
    return (
      <>
        <PageHeader title={modName} subtitle="Vínculo de casa necessário" backHref="/" />
        <div style={{ padding: 'var(--space-4)' }}>
          <EmptyState
            title={`${modName} requer vínculo com a casa`}
            description="Solicite ao administrador para vincular sua conta à residência."
            action={
              <Link href="/">
                <Button variant="primary">Voltar para o início</Button>
              </Link>
            }
          />
        </div>
      </>
    );
  }

  const rawEnabledMap = settingsValues['modules.enabled_map'];
  const enabledMap =
    rawEnabledMap && typeof rawEnabledMap === 'object' && !Array.isArray(rawEnabledMap)
      ? (rawEnabledMap as Record<string, boolean>)
      : {};
  const enabled = LEGACY_TOGGLEABLE_KEYS.has(moduleId)
    ? enabledMap[moduleId] !== false
    : true;

  if (!enabled) {
    return (
      <>
        <PageHeader title={modName} subtitle="Módulo ocultado" backHref="/" />
        <div style={{ padding: 'var(--space-4)' }}>
          <EmptyState
            title={`${modName} está desativado`}
            description="Seus dados continuam preservados. Reative este módulo em Ajustes > Módulos."
            action={
              <Link href="/ajustes/modulos">
                <Button variant="primary">Abrir Ajustes</Button>
              </Link>
            }
          />
        </div>
      </>
    );
  }

  return <>{children}</>;
}
