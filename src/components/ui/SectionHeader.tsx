import React from 'react';
import styles from './SectionHeader.module.scss';

export interface SectionHeaderProps {
  title: string;
  action?: React.ReactNode;
}

export function SectionHeader({ title, action }: SectionHeaderProps) {
  return (
    <div className={styles.header}>
      <h2 className={styles.title}>{title}</h2>
      {action ? <div className={styles.meta}>{action}</div> : null}
    </div>
  );
}
