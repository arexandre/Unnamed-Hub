import React from 'react';
import styles from './ResidentShell.module.scss';

/**
 * Isolated shell for /inara/morador.
 * Deliberately excludes Hub bottom navigation, drawer, streak, and links to other modules.
 */
export function ResidentShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.viewport}>
      <div className={styles.frame}>
        <header className={styles.header}>
          <div className={styles.headerInner}>
            <div>
              <h1 className={styles.title}>Tarefas da casa</h1>
              <p className={styles.subtitle}>Visão compartilhada limitada</p>
            </div>
            <span className={styles.roleTag}>Morador</span>
          </div>
        </header>
        <main className={styles.main}>{children}</main>
        <footer className={styles.footer}>
          Acesso restrito às tarefas domésticas.
        </footer>
      </div>
    </div>
  );
}
