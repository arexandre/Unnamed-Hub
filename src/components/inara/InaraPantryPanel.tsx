'use client';

import React from 'react';
import Link from 'next/link';
import { Construction, ListChecks, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import styles from './InaraWorkspace.module.scss';

export function InaraPantryPanel({
  isResident = false,
}: {
  isResident?: boolean;
  onNotify?: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  return (
    <section className={styles.underConstructionCard}>
      <div className={styles.underConstructionIcon} aria-hidden="true">
        <Construction size={28} />
      </div>
      <span className={styles.soonBadge}>Em construção</span>
      <h2 className={styles.underConstructionTitle}>Despensa Inteligente em breve</h2>
      <p className={styles.underConstructionDesc}>
        Estamos preparando a próxima fase da Despensa com estimativa automática de duração e
        validade baseada no consumo real da casa, para avisar quando algo estiver perto de acabar
        sem exigir cadastro manual a cada compra.
      </p>
      {!isResident && (
        <div className={styles.inlineActions}>
          <Link href="/inara/compras">
            <Button size="sm">
              <ShoppingCart size={14} aria-hidden="true" />
              <span>Ir para Compras</span>
            </Button>
          </Link>
          <Link href="/inara/tarefas">
            <Button size="sm" variant="secondary">
              <ListChecks size={14} aria-hidden="true" />
              <span>Ver Tarefas</span>
            </Button>
          </Link>
        </div>
      )}
    </section>
  );
}
