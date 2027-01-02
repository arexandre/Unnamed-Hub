'use client';

import React from 'react';
import Link from 'next/link';
import type { PermissionModuleKey } from '@/core/auth/policies';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import { MODULE_MAP } from '@/core/moduleRegistry';
import type { ModuleId } from '@/core/types';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { PageHeader } from './PageHeader';

const EXTRA_MODULE_NAMES: Partial<Record<PermissionModuleKey, string>> = {
  calendario: 'Super Calendário',
  metas: 'Metas',
};

export function ModuleGuard({
  moduleId,
  children,
}: {
  moduleId: PermissionModuleKey;
  children: React.ReactNode;
}) {
  const { state } = useHub();
  const { isModuleAllowed } = useSession();

  const isCoreModule = moduleId in MODULE_MAP;
  const modName = isCoreModule
    ? MODULE_MAP[moduleId as ModuleId].name
    : EXTRA_MODULE_NAMES[moduleId] ?? moduleId;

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

  const enabled = isCoreModule
    ? state.settings.enabledModules[moduleId as ModuleId] !== false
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
