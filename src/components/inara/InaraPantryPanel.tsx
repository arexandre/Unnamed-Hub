'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PackageOpen, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { EvaluatedPantryItem, PantryLocation } from '@/core/inara/pantryEngine';
import styles from './InaraWorkspace.module.scss';

const LOC_LABELS: Record<PantryLocation, string> = {
  armario: 'Armário',
  geladeira: 'Geladeira',
  freezer: 'Freezer',
  limpeza: 'Limpeza',
  outro: 'Outro',
};

export function InaraPantryPanel({
  isResident = false,
  onNotify,
}: {
  isResident?: boolean;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const [items, setItems] = useState<EvaluatedPantryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [locFilter, setLocFilter] = useState<string>('all');
  const [alertFilter, setAlertFilter] = useState<'all' | 'expiring' | 'low_stock' | 'opened'>('all');

  const [name, setName] = useState('');
  const [location, setLocation] = useState<PantryLocation>('geladeira');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('un');
  const [minQuantity, setMinQuantity] = useState('1');
  const [expiresAt, setExpiresAt] = useState('');
  const [openShelfLifeDays, setOpenShelfLifeDays] = useState<number | null>(null);
  const [pantrySuggestions, setPantrySuggestions] = useState<
    Array<{
      id: string;
      name: string;
      shoppingCategory: string;
      defaultUnit: string;
      defaultLocation: PantryLocation;
      defaultOpenShelfLifeDays: number | null;
    }>
  >([]);

  const apiBase = isResident ? '/api/inara/morador/pantry' : '/api/inara/pantry';

  const loadPantry = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiBase, { cache: 'no-store' });
      const json = (await res.json()) as { ok?: boolean; items?: EvaluatedPantryItem[] };
      if (res.ok && json.ok) {
        setItems(json.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    void loadPantry();
  }, [loadPantry]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (isResident || !name.trim()) return;
    const res = await fetch('/api/inara/pantry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        location,
        quantity: Number(quantity) || 1,
        unit: unit.trim() || 'un',
        minQuantity: Number(minQuantity) || 0,
        expiresAt: expiresAt || null,
        openShelfLifeDays,
      }),
    });
    if (res.ok) {
      setName('');
      setExpiresAt('');
      setOpenShelfLifeDays(null);
      setPantrySuggestions([]);
      onNotify('Item adicionado à despensa!');
      void loadPantry();
    } else {
      onNotify('Erro ao adicionar item.', 'err');
    }
  }

  async function handleAdjustQty(item: EvaluatedPantryItem, deltaQty: number) {
    const res = await fetch(`${apiBase}/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deltaQty }),
    });
    if (res.ok) {
      void loadPantry();
    }
  }

  async function handleOpenToday(item: EvaluatedPantryItem, shelfDays: number) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const res = await fetch(`${apiBase}/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ openedAt: todayIso, openShelfLifeDays: shelfDays }),
    });
    if (res.ok) {
      onNotify(`${item.name} marcado como aberto (validade ${shelfDays}d).`);
      void loadPantry();
    }
  }

  async function handleSendToShopping(item: EvaluatedPantryItem) {
    const res = await fetch(`/api/inara/pantry/${item.id}/to-shopping`, {
      method: 'POST',
    });
    const json = (await res.json()) as { added?: boolean; skipped?: boolean };
    if (res.ok) {
      onNotify(
        json.added
          ? `${item.name} enviado para a lista de compras!`
          : `${item.name} já está na lista de compras.`
      );
    }
  }

  async function handleDelete(item: EvaluatedPantryItem) {
    const res = await fetch(`/api/inara/pantry/${item.id}`, { method: 'DELETE' });
    if (res.ok) {
      onNotify('Item removido da despensa.');
      void loadPantry();
    }
  }

  const filtered = items.filter((item) => {
    if (locFilter !== 'all' && item.location !== locFilter) return false;
    if (alertFilter === 'expiring') {
      return item.status === 'expired' || item.status === 'expiring_soon';
    }
    if (alertFilter === 'low_stock') {
      return item.status === 'low_stock' || item.quantity <= item.minQuantity;
    }
    if (alertFilter === 'opened') {
      return item.isOpened;
    }
    return true;
  });

  return (
    <>
      {!isResident && (
        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>
            <span>
              <Plus size={16} aria-hidden="true" /> Adicionar à Despensa
            </span>
          </h2>
          <form className={styles.formRow} onSubmit={(e) => void handleAdd(e)}>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Item</label>
              <input
                className={styles.input}
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (!val.trim()) {
                    setPantrySuggestions([]);
                    return;
                  }
                  void fetch(`/api/catalogs/shopping?q=${encodeURIComponent(val.trim())}`)
                    .then((r) => r.json())
                    .then((j: { ok?: boolean; items?: typeof pantrySuggestions }) => {
                      if (j.ok && Array.isArray(j.items)) {
                        setPantrySuggestions(j.items.slice(0, 6));
                      }
                    })
                    .catch(() => {});
                }}
                placeholder="Ex.: Leite integral, Arroz..."
                required
              />
              {pantrySuggestions.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                  {pantrySuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setName(s.name);
                        setLocation(s.defaultLocation);
                        setUnit(s.defaultUnit);
                        setOpenShelfLifeDays(s.defaultOpenShelfLifeDays);
                        setPantrySuggestions([]);
                      }}
                      style={{ fontSize: '0.75rem', padding: '3px 8px', borderRadius: 999, border: '1px solid var(--border-subtle)', background: 'var(--bg-subtle)', color: 'var(--text)', cursor: 'pointer' }}
                    >
                      {s.name} ({LOC_LABELS[s.defaultLocation]})
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className={styles.field} style={{ maxWidth: 130 }}>
              <label className={styles.fieldLabel}>Local</label>
              <select
                className={styles.select}
                value={location}
                onChange={(e) => setLocation(e.target.value as PantryLocation)}
              >
                <option value="geladeira">Geladeira</option>
                <option value="armario">Armário</option>
                <option value="freezer">Freezer</option>
                <option value="limpeza">Limpeza</option>
                <option value="outro">Outro</option>
              </select>
            </div>
            <div className={styles.field} style={{ maxWidth: 85 }}>
              <label className={styles.fieldLabel}>Qtd.</label>
              <input
                className={styles.input}
                type="number"
                step="0.5"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </div>
            <div className={styles.field} style={{ maxWidth: 85 }}>
              <label className={styles.fieldLabel}>Unid.</label>
              <input
                className={styles.input}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="un/kg/L"
              />
            </div>
            <div className={styles.field} style={{ maxWidth: 85 }}>
              <label className={styles.fieldLabel}>Mínimo</label>
              <input
                className={styles.input}
                type="number"
                step="0.5"
                min="0"
                value={minQuantity}
                onChange={(e) => setMinQuantity(e.target.value)}
              />
            </div>
            <div className={styles.field} style={{ maxWidth: 150 }}>
              <label className={styles.fieldLabel}>Validade</label>
              <input
                className={styles.input}
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm">
              Adicionar
            </Button>
          </form>
        </section>
      )}

      <section className={styles.sectionCard}>
        <div className={styles.headerRow}>
          <div className={styles.tabBar}>
            {[
              ['all', 'Tudo'],
              ['geladeira', 'Geladeira'],
              ['armario', 'Armário'],
              ['freezer', 'Freezer'],
              ['limpeza', 'Limpeza'],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`${styles.tabBtn} ${locFilter === k ? styles.tabBtnActive : ''}`}
                onClick={() => setLocFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className={styles.tabBar}>
            {[
              ['all', 'Todos'],
              ['expiring', 'Atenção / Vencendo'],
              ['low_stock', 'Estoque baixo'],
              ['opened', 'Abertos'],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`${styles.tabBtn} ${alertFilter === k ? styles.tabBtnActive : ''}`}
                onClick={() => setAlertFilter(k as typeof alertFilter)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading && items.length === 0 ? null : filtered.length === 0 ? (
          <p className={styles.subtitle}>Nenhum item encontrado na despensa.</p>
        ) : (
          filtered.map((item) => (
            <div key={item.id} className={styles.listItem} style={{ flexWrap: 'wrap' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong>{item.name}</strong>
                  <span className={styles.statHint}>
                    {LOC_LABELS[item.location]} · {item.quantity} {item.unit}
                  </span>
                  {item.status === 'expired' && (
                    <span className={styles.urgencyAlta}>Vencido</span>
                  )}
                  {item.status === 'expiring_soon' && (
                    <span className={styles.urgencyNormal}>
                      Vence em {item.daysUntilExpiry}d
                    </span>
                  )}
                  {item.status === 'low_stock' && (
                    <span className={styles.urgencyNormal}>Estoque baixo</span>
                  )}
                  {item.status === 'ok' && (
                    <span className={styles.urgencyBaixa}>OK</span>
                  )}
                </div>
                <div className={styles.subtitle}>
                  {item.isOpened
                    ? `Aberto em ${item.openedAt} (val. efetiva: ${item.effectiveExpiryDate || '—'})`
                    : item.effectiveExpiryDate
                      ? `Validade: ${item.effectiveExpiryDate}`
                      : 'Sem validade definida'}
                </div>
              </div>

              <div className={styles.taskActions}>
                <button
                  type="button"
                  className={styles.miniBtn}
                  onClick={() => void handleAdjustQty(item, -1)}
                >
                  -1
                </button>
                <button
                  type="button"
                  className={styles.miniBtn}
                  onClick={() => void handleAdjustQty(item, 1)}
                >
                  +1
                </button>
                {!item.isOpened && (
                  <>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      title="Marcar como aberto hoje (3 dias)"
                      onClick={() => void handleOpenToday(item, 3)}
                    >
                      <PackageOpen size={12} aria-hidden="true" /> Abri (3d)
                    </button>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      title="Marcar como aberto hoje (7 dias)"
                      onClick={() => void handleOpenToday(item, 7)}
                    >
                      Abri (7d)
                    </button>
                  </>
                )}
                {!isResident && (
                  <>
                    <button
                      type="button"
                      className={`${styles.miniBtn} ${styles.miniBtnPrimary}`}
                      onClick={() => void handleSendToShopping(item)}
                    >
                      <ShoppingCart size={12} aria-hidden="true" /> Compras
                    </button>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      onClick={() => void handleDelete(item)}
                      aria-label={`Remover ${item.name}`}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </section>
    </>
  );
}
