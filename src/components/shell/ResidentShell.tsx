'use client';

import React from 'react';
import { LogOut } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import { BrandStars } from '@/components/ui/BrandStars';
import styles from './ResidentShell.module.scss';

/**
 * Isolated shell for /inara/morador.
 * Deliberately excludes Hub bottom navigation, sidebar, streak, and links to other modules.
 */
export function ResidentShell({ children }: { children: React.ReactNode }) {
  const { logout } = useSession();

  return (
    <div className={styles.viewport}>
      <div className={styles.frame}>
        <header className={styles.header}>
          <div className={styles.headerInner}>
            <div className={styles.brandGroup}>
              <span className={styles.starMark}>
                <BrandStars variant="mark" size={22} />
              </span>
              <div>
                <h1 className={styles.title}>Inara</h1>
                <p className={styles.subtitle}>Casa compartilhada</p>
              </div>
            </div>
            <div className={styles.headerRight}>
              <span className={styles.roleTag}>Morador</span>
              <button
                type="button"
                className={styles.logoutBtn}
                onClick={() => void logout()}
                aria-label="Sair"
                title="Sair"
              >
                <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>
        <main className={styles.main}>{children}</main>
        <footer className={styles.footer}>
          Acesso isolado à gestão da casa.
        </footer>
      </div>
    </div>
  );
}
