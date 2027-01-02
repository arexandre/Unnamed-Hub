'use client';

import React from 'react';
import Link from 'next/link';
import { UserRound } from 'lucide-react';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { InaraWorkspace } from './InaraWorkspace';
import styles from './Inara.module.scss';

export function InaraView() {
  return (
    <ModuleGuard moduleId="inara">
      <PageHeader
        title="Inara"
        subtitle="Tarefas, calendário da casa, compras e mural"
        backHref="/"
        right={
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Link href="/ajustes/regras?tab=inara">
              <Button size="sm" variant="ghost">Regras</Button>
            </Link>
            <Link href="/inara/morador">
              <Button size="sm" variant="ghost">
                <UserRound size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Morador</span>
              </Button>
            </Link>
          </div>
        }
      />

      <InaraWorkspace apiBase="/api/inara" />

      <div className={styles.page}>
        <Card compact subtle>
          <div className={styles.residentLinkCard}>
            <div className={styles.residentCopy}>
              <span className={styles.residentTitle}>Visão compartilhada (/inara/morador)</span>
              <span className={styles.residentDesc}>
                Mesma gestão da casa, isolada do restante do Hub para moradores.
              </span>
            </div>
            <Link href="/inara/morador">
              <Button size="sm">Abrir</Button>
            </Link>
          </div>
        </Card>
      </div>
    </ModuleGuard>
  );
}
