'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import {
  ACTIVES_COMPENDIUM,
  ACTIVES_LIST,
  type ActiveIngredientId,
} from '@/core/avenca/activesCompendium';
import styles from './ActiveIngredientPicker.module.scss';

export interface ActiveIngredientPickerProps {
  id?: string;
  label?: string;
  placeholder?: string;
  helperText?: string;
  mode?: 'multi' | 'single';
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  maxItems?: number;
  compact?: boolean;
}

const INTENSITY_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Suave',
  2: 'Moderado',
  3: 'Forte',
};

function normalizeQuery(value: string): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function ActiveIngredientPicker({
  id,
  label,
  placeholder = 'Buscar ativo (ex.: niacinamida, retinol, glicólico...)',
  helperText,
  mode = 'multi',
  selectedIds,
  onChange,
  maxItems = 8,
  compact = false,
}: ActiveIngredientPickerProps) {
  const autoId = useId();
  const inputId = id ?? `active-picker-${autoId}`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  const filtered = useMemo(() => {
    const q = normalizeQuery(query);
    return ACTIVES_LIST.filter((act) => {
      if (mode === 'multi' && selectedIds.includes(act.id)) return false;
      if (!q) return true;
      const hay = normalizeQuery(
        `${act.name} ${act.canonicalLabel} ${act.id} ${act.category} ${act.mainFunction} ${act.aliases.join(' ')}`
      );
      return hay.includes(q);
    });
  }, [query, mode, selectedIds]);

  const selectedLabelForSingle = useMemo(() => {
    if (mode !== 'single' || selectedIds.length === 0) return '';
    const first = selectedIds[0] as ActiveIngredientId;
    return ACTIVES_COMPENDIUM[first]?.name ?? first;
  }, [mode, selectedIds]);

  function handleSelect(activeId: ActiveIngredientId) {
    if (mode === 'single') {
      onChange([activeId]);
      setQuery('');
      setOpen(false);
      return;
    }
    if (selectedIds.includes(activeId) || selectedIds.length >= maxItems) return;
    onChange([...selectedIds, activeId]);
    setQuery('');
    setOpen(false);
  }

  function handleRemove(activeId: string) {
    onChange(selectedIds.filter((item) => item !== activeId));
  }

  return (
    <div ref={containerRef} className={styles.root}>
      {label ? (
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
      ) : null}

      <div className={styles.searchWrap}>
        <span className={styles.searchIcon} aria-hidden="true">
          <Search size={compact ? 13 : 15} strokeWidth={1.8} />
        </span>
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          className={`${styles.searchInput} ${compact ? styles.searchInputCompact : ''}`}
          placeholder={
            mode === 'single' && selectedLabelForSingle
              ? selectedLabelForSingle
              : placeholder
          }
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
        />
        {query ? (
          <button
            type="button"
            className={styles.clearBtn}
            onClick={() => setQuery('')}
            aria-label="Limpar busca"
          >
            <X size={13} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div className={styles.dropdown} role="listbox" aria-label={label ?? 'Lista de ativos'}>
          {filtered.length === 0 ? (
            <div className={styles.emptyRow}>Nenhum ativo encontrado para essa busca.</div>
          ) : (
            filtered.map((act) => {
              const isSelected = selectedIds.includes(act.id);
              const badgeCls =
                act.intensityLevel === 3
                  ? styles.level3
                  : act.intensityLevel === 2
                  ? styles.level2
                  : styles.level1;
              return (
                <button
                  key={act.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`${styles.option} ${isSelected ? styles.optionSelected : ''}`}
                  onClick={() => handleSelect(act.id)}
                >
                  <div className={styles.optionCopy}>
                    <span className={styles.optionTitle}>{act.name}</span>
                    <span className={styles.optionMeta}>
                      {act.category} · {act.mainFunction}
                    </span>
                  </div>
                  {isSelected ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <span className={`${styles.intensityBadge} ${badgeCls}`}>
                      {INTENSITY_LABEL[act.intensityLevel]}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      ) : null}

      {mode === 'multi' && selectedIds.length > 0 ? (
        <div className={styles.selectedRow}>
          {selectedIds.map((itemId) => {
            const name = ACTIVES_COMPENDIUM[itemId as ActiveIngredientId]?.name ?? itemId;
            return (
              <button
                key={itemId}
                type="button"
                className={styles.tag}
                onClick={() => handleRemove(itemId)}
                aria-label={`Remover ${name}`}
              >
                <span className={styles.tagText}>{name}</span>
                <X size={12} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      ) : mode === 'single' && selectedLabelForSingle ? (
        <div className={styles.selectedRow}>
          <span className={`${styles.tag} ${styles.tagStatic}`}>
            <span className={styles.tagText}>{selectedLabelForSingle}</span>
          </span>
        </div>
      ) : helperText ? (
        <span className={styles.hint}>{helperText}</span>
      ) : null}
    </div>
  );
}
