'use client';

import React from 'react';
import Link from 'next/link';
import { ChefHat, ListChecks, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import styles from './InaraWorkspace.module.scss';

export function InaraRecipesPanel({
  onNotify: _onNotify,
}: {
  onNotify?: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  return (
    <section className={styles.underConstructionCard}>
      <div className={styles.underConstructionIcon} aria-hidden="true">
        <ChefHat size={28} />
      </div>
      <span className={styles.soonBadge}>Em construção</span>
      <h2 className={styles.underConstructionTitle}>Livro de Receitas da Casa em breve</h2>
      <p className={styles.underConstructionDesc}>
        Na próxima fase, suas receitas serão conectadas à Despensa Inteligente para sugerir o que
        cozinhar com o que já tem em casa, dar baixa automática no estoque e enviar ingredientes
        faltantes direto para a Lista de Compras.
      </p>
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
    </section>
  );
}
