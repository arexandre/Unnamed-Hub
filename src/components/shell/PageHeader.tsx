import React from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import styles from './PageHeader.module.scss';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  right?: React.ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  backHref,
  backLabel = 'Voltar para Hoje',
  right,
}: PageHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.left}>
          {backHref ? (
            <Link href={backHref} className={styles.backLink} aria-label={backLabel}>
              <ChevronLeft size={20} strokeWidth={1.75} />
            </Link>
          ) : null}
          <div className={styles.titles}>
            <h1 className={styles.title}>{title}</h1>
            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          </div>
        </div>
        {right ? <div className={styles.right}>{right}</div> : null}
      </div>
    </header>
  );
}
