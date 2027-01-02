'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarPlus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import {
  extractCanonicalActivesFromText,
  findActiveIngredient,
} from '@/core/avenca/activesCompendium';
import { getProductPaoStatus } from '@/core/avenca/clinicalEngine';
import type {
  AvencaMedication,
  AvencaProductFull,
  AvencaProfileState,
} from '@/core/avenca/types';
import { getAvencaCategoryLabel } from '@/core/sprint4/avenca';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Textarea } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { AddProductSheet } from './AddProductSheet';
import { ProductBottle } from './ProductBottle';
import { PurchaseAdvisorSheet } from './PurchaseAdvisorSheet';
import styles from './Avenca.module.scss';

type BancadaFilter = 'all' | 'face' | 'body' | 'targeted' | 'incompatible';

export interface AvencaBancadaPanelProps {
  profile: AvencaProfileState;
  products: AvencaProductFull[];
  medications: AvencaMedication[];
  logicalToday: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
  onInspectActive: (activeId: string) => void;
  onOpenCompendium: () => void;
}

export function AvencaBancadaPanel({
  profile,
  products,
  medications,
  logicalToday,
  onRefresh,
  onNotify,
  onInspectActive,
  onOpenCompendium,
}: AvencaBancadaPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState<BancadaFilter>('all');
  const [onlyShared, setOnlyShared] = useState(false);

  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AvencaProductFull | null>(null);
  const [advisorOpen, setAdvisorOpen] = useState(false);

  // Quarantine modal
  const [quarantineTarget, setQuarantineTarget] = useState<AvencaProductFull | null>(null);
  const [quarantineReason, setQuarantineReason] = useState('');
  const [quarantineBusy, setQuarantineBusy] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (p.status === 'archived') return false;
      if (zoneFilter === 'incompatible') {
        if (!p.quarantined) return false;
      } else {
        if (p.quarantined) return false;
        if (zoneFilter === 'face' && p.bodyZone !== 'face' && p.bodyZone !== 'face_body') {
          return false;
        }
        if (zoneFilter === 'body' && p.bodyZone !== 'body' && p.bodyZone !== 'face_body') {
          return false;
        }
        if (zoneFilter === 'targeted' && p.bodyZone !== 'targeted') {
          return false;
        }
      }
      if (onlyShared && !p.isShared) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.activeIngredient.toLowerCase().includes(q) ||
        p.keyActives.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [products, searchQuery, zoneFilter, onlyShared]);

  async function handleRestock(productId: string) {
    try {
      const res = await fetch(`/api/avenca/products/${encodeURIComponent(productId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restock' }),
      });
      if (res.ok) {
        onNotify('Estoque renovado e contador zerado.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao renovar estoque.', 'alert');
    }
  }

  async function handleToggleHolyGrail(p: AvencaProductFull) {
    try {
      const res = await fetch(`/api/avenca/products/${encodeURIComponent(p.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isHolyGrail: !p.isHolyGrail }),
      });
      if (res.ok) {
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao atualizar favorito.', 'alert');
    }
  }

  async function handleToggleTodayQueue(productId: string) {
    const exists = profile.todayCustomProductIds.includes(productId);
    const nextIds = exists
      ? profile.todayCustomProductIds.filter((id) => id !== productId)
      : [...profile.todayCustomProductIds, productId];
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ todayCustomProductIds: nextIds }),
      });
      if (res.ok) {
        onNotify(exists ? 'Removido da fila + Hoje.' : 'Adicionado à fila + Hoje.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao atualizar fila + Hoje.', 'alert');
    }
  }

  async function handleConfirmQuarantine(e: React.FormEvent) {
    e.preventDefault();
    if (!quarantineTarget || !quarantineReason.trim() || quarantineBusy) return;
    setQuarantineBusy(true);
    try {
      const res = await fetch(
        `/api/avenca/products/${encodeURIComponent(quarantineTarget.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'quarantine',
            incompatibleReason: quarantineReason.trim(),
          }),
        }
      );
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        onNotify(json.error ?? 'Erro ao mover para Incompatíveis.', 'alert');
        return;
      }
      setQuarantineTarget(null);
      setQuarantineReason('');
      onNotify('Produto movido para Incompatíveis.');
      await onRefresh();
    } catch {
      onNotify('Sem conexão ao mover produto.', 'alert');
    } finally {
      setQuarantineBusy(false);
    }
  }

  async function handleRestoreQuarantine(productId: string) {
    try {
      const res = await fetch(`/api/avenca/products/${encodeURIComponent(productId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore_quarantine' }),
      });
      if (res.ok) {
        onNotify('Produto restaurado para a Bancada.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao restaurar produto.', 'alert');
    }
  }

  async function handleDeleteProduct(productId: string) {
    try {
      const res = await fetch(`/api/avenca/products/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        onNotify('Produto excluído.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao excluir produto.', 'alert');
    }
  }

  return (
    <div className={styles.stack}>
      <div className={styles.rowBetween}>
        <div className={styles.rowGap2}>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setEditingProduct(null);
              setProductSheetOpen(true);
            }}
          >
            <Plus size={15} strokeWidth={2} aria-hidden="true" />
            <span>Novo produto</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setAdvisorOpen(true)}>
            <ShoppingBag size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Consultor de Compra</span>
          </Button>
        </div>

        <Button size="sm" variant="ghost" onClick={onOpenCompendium}>
          <BookOpen size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Compêndio (16 Ativos)</span>
        </Button>
      </div>

      <Card compact>
        <div className={styles.stack}>
          <div className={styles.rowGap2}>
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            <div style={{ flex: 1 }}>
              <Input
                id="bancada-search"
                placeholder="Buscar produto, marca ou ativo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.chipStrip}>
            {(
              [
                ['all', 'Tudo'],
                ['face', 'Rosto'],
                ['body', 'Corpo'],
                ['targeted', 'Específicos'],
                ['incompatible', 'Incompatíveis'],
              ] as [BancadaFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`${styles.chip} ${zoneFilter === key ? styles.chipActive : ''}`}
                onClick={() => setZoneFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <Toggle
            checked={onlyShared}
            onChange={setOnlyShared}
            label="Mostrar apenas Compartilhados"
          />
        </div>
      </Card>

      {filteredProducts.length === 0 ? (
        <EmptyState
          title={
            zoneFilter === 'incompatible'
              ? 'Nenhum produto em Incompatíveis'
              : 'Nenhum frasco nesta visão'
          }
          description={
            zoneFilter === 'incompatible'
              ? 'Produtos que causarem irritação podem ser movidos para quarentena com motivo.'
              : 'Adicione os produtos do seu lavabo ou use o Consultor de Compra para avaliar um novo ativo.'
          }
          action={
            zoneFilter !== 'incompatible' ? (
              <Button
                variant="primary"
                onClick={() => {
                  setEditingProduct(null);
                  setProductSheetOpen(true);
                }}
              >
                + Cadastrar primeiro produto
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className={styles.productsGrid}>
          {filteredProducts.map((p) => {
            const pao = getProductPaoStatus(
              p.openedAt,
              p.paoMonths,
              [...p.keyActives, p.activeIngredient],
              logicalToday
            );
            const inTodayQueue = profile.todayCustomProductIds.includes(p.id);
            const resolvedActives = new Map<string, string>();
            for (const k of p.keyActives) {
              const found = findActiveIngredient(k);
              if (found) resolvedActives.set(found.id, found.name);
            }
            if (resolvedActives.size === 0 && p.activeIngredient) {
              for (const found of extractCanonicalActivesFromText(p.activeIngredient)) {
                resolvedActives.set(found.id, found.name);
              }
            }

            return (
              <Card key={p.id} compact>
                <div className={styles.stack}>
                  <div className={styles.productCardTop}>
                    <span className={styles.bottleWrap}>
                      <ProductBottle
                        style={p.bottleStyle}
                        tone={p.bottleTone}
                        accentColor={p.accentColor}
                        volume={p.volume}
                        usageCount={p.usageCount}
                        scale="sm"
                        label={p.name}
                      />
                    </span>

                    <div className={styles.productCopy}>
                      <div className={styles.rowBetween}>
                        <span className={styles.stepTitle}>{p.name}</span>
                        <span className={styles.badgeNeutral}>Nível {p.intensityLevel}</span>
                      </div>
                      <span className={styles.stepMeta}>
                        {p.brand ? `${p.brand} · ` : ''}
                        {getAvencaCategoryLabel(p.category)} · {p.volume}
                        {p.usageCount > 0 ? ` · ${p.usageCount} usos` : ''}
                      </span>

                      <div className={styles.productBadges}>
                        {pao.status === 'expired' ? (
                          <span className={styles.badgeAlert}>PAO Vencido</span>
                        ) : pao.status === 'expiring_soon' ? (
                          <span className={styles.badgeWarn}>
                            Vence em {pao.daysRemaining}d
                          </span>
                        ) : pao.status === 'ok' ? (
                          <span className={styles.badgeOk}>PAO {p.paoMonths}M OK</span>
                        ) : null}

                        {pao.oxidationAlert ? (
                          <span className={styles.badgeWarn} title={pao.oxidationReason ?? ''}>
                            <AlertTriangle size={11} /> Oxidação
                          </span>
                        ) : null}

                        {p.restockCount > 0 ? (
                          <span className={styles.badgeOk}>{p.restockCount}x renovado</span>
                        ) : null}
                      </div>

                      {resolvedActives.size > 0 ? (
                        <div className={styles.chipStrip} style={{ marginTop: 4 }}>
                          {Array.from(resolvedActives.entries()).map(([id, label]) => (
                            <button
                              key={id}
                              type="button"
                              className={styles.activeBadgeBtn}
                              onClick={() => onInspectActive(id)}
                            >
                              <Sparkles size={11} aria-hidden="true" />
                              <span>{label}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {p.quarantined && p.incompatibleReason ? (
                    <div className={`${styles.guardBanner} ${styles.guardBannerAlert}`}>
                      <span>
                        <strong>Motivo incompatível:</strong> {p.incompatibleReason}
                      </span>
                    </div>
                  ) : p.notes ? (
                    <p className={styles.stepNote}>{p.notes}</p>
                  ) : null}

                  <div className={styles.productActions}>
                    {!p.quarantined ? (
                      <>
                        <button
                          type="button"
                          className={`${styles.miniBtn} ${
                            p.isHolyGrail ? styles.miniBtnHoly : ''
                          }`}
                          onClick={() => void handleToggleHolyGrail(p)}
                        >
                          <Star size={12} aria-hidden="true" />
                          <span>{p.isHolyGrail ? 'Holy Grail' : 'Favoritar'}</span>
                        </button>
                        <button
                          type="button"
                          className={`${styles.miniBtn} ${
                            inTodayQueue ? styles.miniBtnActive : ''
                          }`}
                          onClick={() => void handleToggleTodayQueue(p.id)}
                        >
                          <CalendarPlus size={12} aria-hidden="true" />
                          <span>{inTodayQueue ? 'Na fila + Hoje' : '+ Hoje'}</span>
                        </button>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          onClick={() => void handleRestock(p.id)}
                        >
                          <RefreshCw size={12} aria-hidden="true" />
                          <span>Renovar estoque</span>
                        </button>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          onClick={() => {
                            setEditingProduct(p);
                            setProductSheetOpen(true);
                          }}
                        >
                          <Pencil size={12} aria-hidden="true" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
                          onClick={() => {
                            setQuarantineTarget(p);
                            setQuarantineReason('');
                          }}
                        >
                          <AlertTriangle size={12} aria-hidden="true" />
                          <span>Mover para Incompatíveis</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          onClick={() => void handleRestoreQuarantine(p.id)}
                        >
                          <RotateCcw size={12} aria-hidden="true" />
                          <span>Restaurar à Bancada</span>
                        </button>
                        <button
                          type="button"
                          className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
                          onClick={() => void handleDeleteProduct(p.id)}
                        >
                          <Trash2 size={12} aria-hidden="true" />
                          <span>Excluir</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AddProductSheet
        open={productSheetOpen}
        onClose={() => setProductSheetOpen(false)}
        editingProduct={editingProduct}
        logicalToday={logicalToday}
        onSaved={async (msg) => {
          onNotify(msg);
          await onRefresh();
        }}
        onError={(msg) => onNotify(msg, 'alert')}
      />

      <PurchaseAdvisorSheet
        open={advisorOpen}
        onClose={() => setAdvisorOpen(false)}
        profile={profile}
        products={products}
        medications={medications}
        logicalToday={logicalToday}
        onAddedToBench={async (msg) => {
          onNotify(msg);
          await onRefresh();
        }}
        onError={(msg) => onNotify(msg, 'alert')}
      />

      <Sheet
        open={Boolean(quarantineTarget)}
        onClose={() => setQuarantineTarget(null)}
        title="Mover para Incompatíveis"
      >
        <form onSubmit={(e) => void handleConfirmQuarantine(e)} className={styles.stack}>
          <p className={styles.statusNote}>
            Produto: <strong>{quarantineTarget?.name}</strong>. O motivo será lembrado pelo Consultor de Compra caso você avalie fórmulas semelhantes no futuro.
          </p>
          <Textarea
            id="quarantine-reason"
            label="Motivo da incompatibilidade (obrigatório)"
            placeholder="Ex.: Causou ardência nas bochechas, foliculite no queixo ou textura pesada..."
            value={quarantineReason}
            onChange={(e) => setQuarantineReason(e.target.value)}
            required
          />
          <Button
            type="submit"
            variant="danger"
            fullWidth
            disabled={!quarantineReason.trim() || quarantineBusy}
          >
            {quarantineBusy ? 'Movendo...' : 'Confirmar quarentena'}
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
