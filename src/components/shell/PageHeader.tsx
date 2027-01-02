'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bot, ChevronLeft } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import { findActiveModuleByPathname } from '@/core/modules/registry';
import { useHubBackNavigation } from '@/core/navigation/useHubBackNavigation';
import { ModuleBrandLogo } from './moduleIcons';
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
  const pathname = usePathname();
  const { authUser, pendingAiCount } = useSession();
  const goBack = useHubBackNavigation(backHref ?? '/');
  const showAi = !hideAiShortcut && authUser?.aiEnabled === true;
  const activeModule = authUser?.role === 'admin' ? null : findActiveModuleByPathname(pathname);
  const showModuleLogo = Boolean(activeModule?.themeKey);

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.left}>
          {backHref ? (
            <button
              type="button"
              onClick={goBack}
              className={styles.backLink}
              aria-label={backLabel}
            >
              <ChevronLeft size={20} strokeWidth={1.75} />
            </button>
          ) : null}
          {showModuleLogo && activeModule ? (
            <span
              className={styles.moduleLogoBadge}
              data-module-accent={activeModule.accentToken}
              aria-hidden="true"
            >
              <ModuleBrandLogo logoKey={activeModule.logoIconKey} size={17} />
            </span>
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
