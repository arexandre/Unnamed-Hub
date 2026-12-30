import React from 'react';
import styles from './Card.module.scss';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  subtle?: boolean;
  compact?: boolean;
}

export function Card({
  subtle = false,
  compact = false,
  className = '',
  children,
  ...rest
}: CardProps) {
  const classes = [
    styles.card,
    subtle ? styles.subtle : '',
    compact ? styles.compact : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
