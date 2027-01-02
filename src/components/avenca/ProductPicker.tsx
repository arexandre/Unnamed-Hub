'use client';

import React, { useId, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Plus, Search, X } from 'lucide-react';
import type { AvencaProductFull } from '@/core/avenca/types';
import { getAvencaCategoryLabel } from '@/core/sprint4/avenca';
import { ProductBottle } from './ProductBottle';
import styles from './ProductPicker.module.scss';

export interface ProductPickerProps {
  id?: string;
  label?: string;
  placeholder?: string;
  products: AvencaProductFull[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  reorderable?: boolean;
  excludeArchived?: boolean;
  excludeQuarantined?: boolean;
  maxListHeight?: number;
  emptyMessage?: string;
  singleSelect?: boolean;
}

function normalizeQuery(value: string): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function ProductPicker({
  id,
  label,
  placeholder = 'Buscar produto por nome, marca ou categoria...',
  products,
  selectedIds,
  onChange,
  reorderable = false,
  excludeArchived = true,
  excludeQuarantined = true,
  maxListHeight = 200,
  emptyMessage = 'Nenhum produto encontrado na Bancada.',
  singleSelect = false,
}: ProductPickerProps) {
  const autoId = useId();
  const inputId = id ?? `product-picker-${autoId}`;
  const [query, setQuery] = useState('');

  const availableProducts = useMemo(() => {
    return products.filter((p) => {
      if (excludeArchived && p.status === 'archived') return false;
      if (excludeQuarantined && p.quarantined) return false;
      return true;
    });
  }, [products, excludeArchived, excludeQuarantined]);

  const productById = useMemo(
    () => new Map(availableProducts.map((p) => [p.id, p])),
    [availableProducts]
  );

  const filtered = useMemo(() => {
    const q = normalizeQuery(query);
    if (!q) return availableProducts;
    return availableProducts.filter((p) => {
      const hay = normalizeQuery(
        `${p.name} ${p.brand} ${getAvencaCategoryLabel(p.category)} ${p.activeIngredient}`
      );
      return hay.includes(q);
    });
  }, [availableProducts, query]);

  function toggleProduct(productId: string) {
    if (singleSelect) {
      onChange(selectedIds[0] === productId ? [] : [productId]);
      return;
    }
    if (selectedIds.includes(productId)) {
      onChange(selectedIds.filter((item) => item !== productId));
    } else {
      onChange([...selectedIds, productId]);
    }
  }

  function moveItem(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= selectedIds.length) return;
    const copy = [...selectedIds];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    onChange(copy);
  }

  const validSelectedIds = useMemo(
    () => selectedIds.filter((pid) => productById.has(pid)),
    [selectedIds, productById]
  );

  return (
    <div className={styles.root}>
      {label ? (
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
      ) : null}

      {validSelectedIds.length > 0 ? (
        <div className={styles.selectedTray}>
          <span className={styles.selectedLabel}>
            Selecionados ({validSelectedIds.length})
          </span>
          {validSelectedIds.map((pid, idx) => {
            const prod = productById.get(pid);
            if (!prod) return null;
            return (
              <div key={pid} className={styles.selectedRow}>
                <div className={styles.selectedMain}>
                  <ProductBottle
                    style={prod.bottleStyle}
                    tone={prod.bottleTone}
                    accentColor={prod.accentColor}
                    volume={prod.volume}
                    usageCount={prod.usageCount}
                    size={22}
                  />
                  <span className={styles.selectedTitle}>
                    {reorderable ? `${idx + 1}. ` : ''}
                    {prod.name}
                  </span>
                </div>
                <div className={styles.selectedActions}>
                  {reorderable ? (
                    <>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        aria-label={`Subir ${prod.name}`}
                      >
                        <ArrowUp size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        disabled={idx === validSelectedIds.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        aria-label={`Descer ${prod.name}`}
                      >
                        <ArrowDown size={12} aria-hidden="true" />
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => toggleProduct(pid)}
                    aria-label={`Remover ${prod.name}`}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className={styles.searchWrap}>
        <span className={styles.searchIcon} aria-hidden="true">
          <Search size={14} strokeWidth={1.8} />
        </span>
        <input
          id={inputId}
          type="text"
          className={styles.searchInput}
          placeholder={placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query ? (
          <button
            type="button"
            className={styles.clearBtn}
            onClick={() => setQuery('')}
            aria-label="Limpar busca de produtos"
          >
            <X size={13} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className={styles.list} style={{ maxHeight: maxListHeight }} role="listbox" aria-label={label ?? 'Produtos da Bancada'}>
        {filtered.length === 0 ? (
          <div className={styles.empty}>{emptyMessage}</div>
        ) : (
          filtered.map((prod) => {
            const chosen = selectedIds.includes(prod.id);
            return (
              <button
                key={prod.id}
                type="button"
                role="option"
                aria-selected={chosen}
                className={`${styles.row} ${chosen ? styles.rowSelected : ''}`}
                onClick={() => toggleProduct(prod.id)}
              >
                <div className={styles.rowMain}>
                  <ProductBottle
                    style={prod.bottleStyle}
                    tone={prod.bottleTone}
                    accentColor={prod.accentColor}
                    volume={prod.volume}
                    usageCount={prod.usageCount}
                    size={26}
                  />
                  <div className={styles.rowCopy}>
                    <span className={styles.rowTitle}>{prod.name}</span>
                    <span className={styles.rowMeta}>
                      {[prod.brand, getAvencaCategoryLabel(prod.category)].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                </div>
                <span className={`${styles.pickBadge} ${chosen ? styles.pickBadgeActive : ''}`}>
                  {chosen ? <Check size={11} aria-hidden="true" /> : <Plus size={11} aria-hidden="true" />}
                  <span>{chosen ? 'Selecionado' : 'Adicionar'}</span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
