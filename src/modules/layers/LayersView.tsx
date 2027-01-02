'use client';

import React from 'react';
import Link from 'next/link';
import { HardDrive, ListChecks, PlayCircle, Sparkles } from 'lucide-react';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Layers.module.scss';

const PENDING_ITEMS = [
  {
    key: 'r2',
    icon: HardDrive,
    title: 'Bucket Cloudflare R2',
    description: 'Vincular armazenamento de mídia, apostilas e anexos das aulas.',
  },
  {
    key: 'trilhas',
    icon: ListChecks,
    title: 'Migração D1 das trilhas e aulas',
    description: 'Importar módulos, lições, progresso e notas do projeto Layers.',
  },
  {
    key: 'player',
    icon: PlayCircle,
    title: 'Player de estudo integrado',
    description: 'Portar o player e os atalhos de retomada dentro de src/modules/layers/.',
  },
  {
    key: 'adapter',
    icon: Sparkles,
    title: 'Adaptador para o motor de ofensiva',
    description: 'Conectar aulas concluídas ao registro de eventos do Hub (sem dados fictícios).',
  },
];

export function LayersView() {
  return (
    <ModuleGuard moduleId="layers">
      <PageHeader
        title="Layers"
        subtitle="Aguardando migração completa"
        backHref="/apps"
      />

      <div className={styles.page}>
        <Card>
          <div className={styles.sectionCard}>
            <div className={styles.statusLine}>
              <span className={styles.badge}>Aguardando port</span>
              <span className={styles.rowMeta}>src/modules/layers</span>
            </div>

            <h2 className={styles.heroTitle}>
              Pronto para receber a migração completa do Layers (R2 + trilhas + player)
            </h2>

            <p className={styles.bodyText}>
              O módulo já está registrado na arquitetura central do Hub com controle de permissão e
              rota isolada. Nenhum dado fictício é simulado aqui para manter o ambiente limpo até o
              port do código completo.
            </p>

            <div className={styles.actionsRow}>
              <Link href="/apps">
                <Button variant="secondary" size="sm">
                  Voltar aos Módulos
                </Button>
              </Link>
              <Link href="/leitura">
                <Button variant="ghost" size="sm">
                  Abrir Leitura
                </Button>
              </Link>
            </div>
          </div>
        </Card>

        <SectionHeader title="Configuração pendente para ativação" />
        <div className={styles.list}>
          {PENDING_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.key} className={styles.pendingRow}>
                <span className={styles.iconBox}>
                  <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className={styles.pendingCopy}>
                  <span className={styles.rowTitle}>{item.title}</span>
                  <span className={styles.rowMeta}>{item.description}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModuleGuard>
  );
}
