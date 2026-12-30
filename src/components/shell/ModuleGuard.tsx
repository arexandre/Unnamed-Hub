'use client';

import React from 'react';
import Link from 'next/link';
import { useHub } from '@/core/HubProvider';
import { MODULE_MAP } from '@/core/moduleRegistry';
import type { ModuleId } from '@/core/types';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { PageHeader } from './PageHeader';

export function ModuleGuard({
  moduleId,
  children,
}: {
  moduleId: ModuleId;
  children: React.ReactNode;
}) {
  const { state } = useHub();
  const enabled = state.settings.enabledModules[moduleId] !== false;
  const mod = MODULE_MAP[moduleId];

  if (!enabled) {
    return (
      <>
        <PageHeader title={mod.name} subtitle="Módulo ocultado" backHref="/" />
        <div style={{ padding: 'var(--space-4)' }}>
          <EmptyState
            title={`${mod.name} está desativado`}
            description="Seus dados continuam preservados localmente. Reative este módulo em Sistema quando quiser."
            action={
              <Link href="/sistema">
                <Button variant="primary">Abrir Sistema</Button>
              </Link>
            }
          />
        </div>
      </>
    );
  }

  return <>{children}</>;
}
