'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import styles from './error.module.scss';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('hub_error_boundary', error?.message ?? 'unknown');
  }, [error]);

  return (
    <div className={styles.wrap}>
      <div className={styles.card}>
        <span className={styles.iconBox} aria-hidden="true">
          <AlertCircle size={24} strokeWidth={1.75} />
        </span>
        <h1 className={styles.title}>Algo saiu do esperado</h1>
        <p className={styles.desc}>
          Não foi possível carregar esta tela agora. Seus dados continuam seguros e você pode tentar
          novamente ou voltar ao início.
        </p>
        <div className={styles.actions}>
          <Button variant="primary" onClick={() => reset()}>
            Tentar novamente
          </Button>
          <Link href="/">
            <Button variant="secondary">Voltar</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
