'use client';

import React from 'react';
import Link from 'next/link';
import { Bot, ChevronLeft } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import styles from './PageHeader.module.scss';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  right?: React.ReactNode;
  hideAiShortcut?: boolean;
}

export function PageHeader({
  title,
  subtitle,
  backHref,
  backLabel = 'Voltar',
  right,
  hideAiShortcut = false,
}: PageHeaderProps) {
  const { authUser, pendingAiCount } = useSession();
  const showAi = !hideAiShortcut && authUser?.aiEnabled === true;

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
        <div className={styles.right}>
          {right}
          {showAi ? (
            <Link
              href="/ia"
              className={styles.aiLink}
              aria-label={
                pendingAiCount > 0
                  ? `Central da IA (${pendingAiCount} sugestão pendente)`
                  : 'Central da IA'
              }
            >
              <Bot size={19} strokeWidth={1.75} aria-hidden="true" />
              {pendingAiCount > 0 ? (
                <span className={styles.aiBadge}>{pendingAiCount}</span>
              ) : null}
            </Link>
          ) : null}
        </div>
      </div>
    </header>
  );
}
