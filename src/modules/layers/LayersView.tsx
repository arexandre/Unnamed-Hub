'use client';

import React from 'react';
import Link from 'next/link';
import { FolderOpen, ListChecks, PlayCircle, Sparkles } from 'lucide-react';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Layers.module.scss';

const UPCOMING_ITEMS = [
  {
    key: 'materiais',
    icon: FolderOpen,
    title: 'Biblioteca de materiais',
    description: 'Espaço dedicado para suas apostilas, vídeos e anexos de aula.',
  },
  {
    key: 'trilhas',
    icon: ListChecks,
    title: 'Trilhas e lições organizadas',
    description: 'Acompanhe módulos, aulas concluídas e anotações de estudo.',
  },
  {
    key: 'player',
    icon: PlayCircle,
    title: 'Player de estudo integrado',
    description: 'Retome exatamente do ponto onde parou, no celular ou no computador.',
  },
  {
    key: 'ofensiva',
    icon: Sparkles,
    title: 'Integração com seu progresso',
    description: 'Cada aula concluída vai contar automaticamente na sua constância diária.',
  },
];

export function LayersView() {
  return (
    <ModuleGuard moduleId="layers">
      <PageHeader
        title="Layers"
        subtitle="Espaço de estudos em preparação"
        backHref="/apps"
      />

      <div className={styles.page}>
        <Card>
          <div className={styles.sectionCard}>
            <div className={styles.statusLine}>
              <span className={styles.badge}>Em breve</span>
            </div>

            <h2 className={styles.heroTitle}>
              Suas trilhas, materiais e aulas vão morar aqui
            </h2>

            <p className={styles.bodyText}>
              Estamos preparando o espaço de estudos Layers para reunir cursos, anotações e player
              em um só lugar. Enquanto isso, você pode usar o módulo Leitura para acompanhar sua
              rotina de estudos.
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

        <SectionHeader title="O que está chegando" />
        <div className={styles.list}>
          {UPCOMING_ITEMS.map((item) => {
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
