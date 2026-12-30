'use client';

import React from 'react';
import styles from './Input.module.scss';

interface BaseFieldProps {
  label?: string;
  hint?: string;
}

export type InputProps = React.InputHTMLAttributes<HTMLInputElement> & BaseFieldProps;
export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & BaseFieldProps;
export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & BaseFieldProps;

export function Input({ label, hint, id, className = '', ...rest }: InputProps) {
  return (
    <div className={styles.field}>
      {label ? (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      ) : null}
      <input id={id} className={`${styles.control} ${className}`} {...rest} />
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </div>
  );
}

export function Select({ label, hint, id, className = '', children, ...rest }: SelectProps) {
  return (
    <div className={styles.field}>
      {label ? (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      ) : null}
      <select id={id} className={`${styles.control} ${className}`} {...rest}>
        {children}
      </select>
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </div>
  );
}

export function Textarea({ label, hint, id, className = '', ...rest }: TextareaProps) {
  return (
    <div className={styles.field}>
      {label ? (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      ) : null}
      <textarea
        id={id}
        className={`${styles.control} ${styles.textarea} ${className}`}
        {...rest}
      />
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </div>
  );
}
