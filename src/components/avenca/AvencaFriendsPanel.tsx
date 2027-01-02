'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, HeartHandshake, Share2, Trash2, UserPlus } from 'lucide-react';
import {
  extractCanonicalActivesFromText,
  findActiveIngredient,
  type ActiveIngredientData,
} from '@/core/avenca/activesCompendium';
import {
  SKIN_TYPE_LABELS,
  type AvencaProductFull,
  type AvencaSharedConnection,
  type SkinType,
} from '@/core/avenca/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { ProductBottle } from './ProductBottle';
import styles from './Avenca.module.scss';

export interface AvencaFriendsPanelProps {
  allProducts: AvencaProductFull[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

interface FriendsApiPayload {
  ok: boolean;
  inviteCode: string;
  connections: AvencaSharedConnection[];
  mySharedProducts: AvencaProductFull[];
  friendSharedProducts: Record<string, AvencaProductFull[]>;
  error?: string;
}

interface CompatibilityAssessment {
  product: AvencaProductFull;
  verdict: 'ok' | 'caution';
  reason: string;
}

function assessProductForFriend(
  product: AvencaProductFull,
  friendSkinType: SkinType
): CompatibilityAssessment {
  const activesMap = new Map<string, ActiveIngredientData>();
  for (const key of product.keyActives) {
    const found = findActiveIngredient(key);
    if (found) activesMap.set(found.id, found);
  }
  for (const found of extractCanonicalActivesFromText(
    `${product.name} ${product.activeIngredient}`
  )) {
    activesMap.set(found.id, found);
  }

  const actives = Array.from(activesMap.values());
  const cautions: string[] = [];
  const positives: string[] = [];

  for (const act of actives) {
    const indicated = act.indicatedSkinTypes.includes(friendSkinType);
    if (act.intensityLevel === 3 && (friendSkinType === 'sensivel' || friendSkinType === 'seca')) {
      cautions.push(`${act.name} (Nível 3 pede introdução lenta em pele ${SKIN_TYPE_LABELS[friendSkinType]})`);
    } else if (!indicated && act.intensityLevel >= 2) {
      cautions.push(`${act.name}: não é primeira linha para pele ${SKIN_TYPE_LABELS[friendSkinType]}`);
    } else {
      positives.push(act.whyCompatible({ skinType: friendSkinType }));
    }
  }

  if (cautions.length > 0) {
    return {
      product,
      verdict: 'caution',
      reason: cautions.join(' · '),
    };
  }

  if (positives.length > 0) {
    return {
      product,
      verdict: 'ok',
      reason: positives[0],
    };
  }

  if (product.intensityLevel >= 3 && (friendSkinType === 'sensivel' || friendSkinType === 'seca')) {
    return {
      product,
      verdict: 'caution',
      reason: `Fórmula intensa (Nível 3): testar antes em pele ${SKIN_TYPE_LABELS[friendSkinType]}.`,
    };
  }

  return {
    product,
    verdict: 'ok',
    reason: `Boa tolerância estimada para pele ${SKIN_TYPE_LABELS[friendSkinType]}.`,
  };
}

export function AvencaFriendsPanel({
  allProducts,
  onRefresh,
  onNotify,
}: AvencaFriendsPanelProps) {
  const [data, setData] = useState<FriendsApiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState<'manual' | 'hub_code'>('hub_code');
  const [inviteOrUsername, setInviteOrUsername] = useState('');
  const [friendName, setFriendName] = useState('');
  const [friendSkinType, setFriendSkinType] = useState<SkinType>('mista');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [selectedConnId, setSelectedConnId] = useState<string>('');
  const [togglingProductId, setTogglingProductId] = useState<string | null>(null);

  const loadFriends = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/avenca/friends', { cache: 'no-store' });
      const json = (await res.json()) as FriendsApiPayload;
      if (!res.ok || !json.ok) {
        onNotify(json.error ?? 'Erro ao carregar conexões.', 'alert');
        return;
      }
      setData(json);
      setSelectedConnId((prev) =>
        prev && json.connections.some((c) => c.id === prev)
          ? prev
          : json.connections[0]?.id ?? ''
      );
    } catch {
      onNotify('Erro de rede ao carregar Bancada Compartilhada.', 'alert');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadFriends();
  }, [loadFriends]);

  const activeProducts = useMemo(
    () => allProducts.filter((p) => p.status !== 'archived' && !p.quarantined),
    [allProducts]
  );

  const selectedConnection = useMemo(
    () => data?.connections.find((c) => c.id === selectedConnId) ?? null,
    [data?.connections, selectedConnId]
  );

  const compatibilityList = useMemo(() => {
    if (!selectedConnection) return [];
    const sharedMine = activeProducts.filter((p) => p.isShared);
    return sharedMine.map((p) =>
      assessProductForFriend(p, selectedConnection.friendSkinType)
    );
  }, [activeProducts, selectedConnection]);

  const handleCopyCode = async () => {
    if (!data?.inviteCode || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(data.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify(`Código: ${data.inviteCode}`, 'ok');
    }
  };

  const handleAddConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload =
        addMode === 'hub_code'
          ? { mode: 'hub_code', inviteOrUsername, notes }
          : { friendName, friendSkinType, notes };
      const res = await fetch('/api/avenca/friends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotify(json.error ?? 'Não foi possível adicionar conexão.', 'alert');
        return;
      }
      onNotify('Conexão adicionada à Bancada Compartilhada!', 'ok');
      setAddOpen(false);
      setInviteOrUsername('');
      setFriendName('');
      setNotes('');
      await loadFriends();
    } catch {
      onNotify('Erro de rede ao salvar conexão.', 'alert');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveConnection = async (id: string) => {
    try {
      const res = await fetch(`/api/avenca/friends?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotify(json.error ?? 'Erro ao remover conexão.', 'alert');
        return;
      }
      onNotify('Conexão removida.', 'ok');
      await loadFriends();
    } catch {
      onNotify('Erro de rede ao remover conexão.', 'alert');
    }
  };

  const handleToggleShare = async (product: AvencaProductFull) => {
    setTogglingProductId(product.id);
    try {
      const res = await fetch(`/api/avenca/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isShared: !product.isShared }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotify(json.error ?? 'Falha ao atualizar compartilhamento.', 'alert');
        return;
      }
      await Promise.all([onRefresh(), loadFriends()]);
    } catch {
      onNotify('Erro de rede ao atualizar produto.', 'alert');
    } finally {
      setTogglingProductId(null);
    }
  };

  return (
    <div className={styles.stack}>
      <Card compact>
        <div className={styles.rowBetween}>
          <div>
            <strong className={styles.stepTitle}>
              <Share2 size={15} style={{ display: 'inline', marginRight: 6 }} />
              Bancada Compartilhada &amp; Amigos
            </strong>
            <p className={styles.stepMeta}>
              Seu código pessoal:{' '}
              <strong>{loading ? '...' : data?.inviteCode ?? 'AVN-HUB'}</strong>
            </p>
          </div>

          <div className={styles.rowGap2}>
            <Button size="sm" variant="secondary" onClick={handleCopyCode}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copiado' : 'Copiar código'}
            </Button>
            <Button size="sm" variant="primary" onClick={() => setAddOpen(true)}>
              <UserPlus size={14} />
              Conectar Amigo
            </Button>
          </div>
        </div>
      </Card>

      <div className={styles.layoutGrid}>
        {/* Connections & Compatibility Advisor */}
        <div className={styles.stack}>
          <Card compact>
            <div className={styles.stack}>
              <strong className={styles.stepTitle}>Pessoas Conectadas</strong>
              {!data || data.connections.length === 0 ? (
                <EmptyState
                  title="Nenhuma conexão ainda"
                  description="Conecte outro usuário do Hub por código ou cadastre o tipo de pele de alguém que divide o lavabo com você."
                  action={
                    <Button size="sm" variant="primary" onClick={() => setAddOpen(true)}>
                      Adicionar primeira pessoa
                    </Button>
                  }
                />
              ) : (
                <div className={styles.stack}>
                  {data.connections.map((conn) => {
                    const selected = conn.id === selectedConnId;
                    const friendItems = data.friendSharedProducts[conn.id] ?? [];
                    return (
                      <div
                        key={conn.id}
                        className={styles.stepRow}
                        style={{
                          borderColor: selected ? 'var(--brand-primary)' : undefined,
                          cursor: 'pointer',
                        }}
                        onClick={() => setSelectedConnId(conn.id)}
                      >
                        <div className={styles.stepCopy}>
                          <div className={styles.rowGap2}>
                            <strong className={styles.stepTitle}>{conn.friendName}</strong>
                            <span className={styles.tagPill}>
                              Pele {SKIN_TYPE_LABELS[conn.friendSkinType]}
                            </span>
                            {conn.friendUserId ? (
                              <span className={styles.badgeOk}>Usuário Hub</span>
                            ) : null}
                          </div>
                          {conn.notes ? (
                            <p className={styles.stepMeta}>{conn.notes}</p>
                          ) : null}
                          {friendItems.length > 0 ? (
                            <p className={styles.stepNote}>
                              {friendItems.length} frasco(s) compartilhado(s) por{' '}
                              {conn.friendName}
                            </p>
                          ) : null}
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Remover ${conn.friendName}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleRemoveConnection(conn.id);
                          }}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          <Card compact>
            <div className={styles.stack}>
              <div className={styles.rowGap2}>
                <HeartHandshake size={16} />
                <strong className={styles.stepTitle}>
                  Consultor de Compatibilidade entre Peles
                </strong>
              </div>

              {!selectedConnection ? (
                <p className={styles.stepMeta}>
                  Selecione ou adicione uma pessoa ao lado para cruzar seus frascos compartilhados
                  com o tipo de pele dela.
                </p>
              ) : compatibilityList.length === 0 ? (
                <p className={styles.stepMeta}>
                  Marque pelo menos um frasco como <strong>Compartilhado</strong> abaixo para
                  avaliar com {selectedConnection.friendName} (pele{' '}
                  {SKIN_TYPE_LABELS[selectedConnection.friendSkinType]}).
                </p>
              ) : (
                <div className={styles.stack}>
                  <p className={styles.stepMeta}>
                    Cruzamento para <strong>{selectedConnection.friendName}</strong> (pele{' '}
                    {SKIN_TYPE_LABELS[selectedConnection.friendSkinType]}):
                  </p>
                  {compatibilityList.map((item) => (
                    <div key={item.product.id} className={styles.stepRow}>
                      <ProductBottle
                        style={item.product.bottleStyle}
                        tone={item.product.bottleTone}
                        accentColor={item.product.accentColor}
                        volume={item.product.volume}
                        usageCount={item.product.usageCount}
                        scale="sm"
                      />
                      <div className={styles.stepCopy}>
                        <div className={styles.rowBetween}>
                          <strong className={styles.stepTitle}>{item.product.name}</strong>
                          <span
                            className={
                              item.verdict === 'ok' ? styles.badgeOk : styles.badgeWarn
                            }
                          >
                            {item.verdict === 'ok' ? 'Compatível' : 'Pede cautela'}
                          </span>
                        </div>
                        <p className={styles.stepMeta}>{item.reason}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Toggle own products sharing */}
        <Card compact>
          <div className={styles.stack}>
            <strong className={styles.stepTitle}>Meus Frascos Compartilháveis</strong>
            <p className={styles.stepMeta}>
              Ative em 1 toque quais produtos da sua bancada ficam disponíveis no lavabo comum.
            </p>
            {activeProducts.length === 0 ? (
              <EmptyState
                title="Bancada vazia"
                description="Adicione produtos na aba Bancada para poder compartilhá-los."
              />
            ) : (
              <div className={styles.stack}>
                {activeProducts.map((prod) => (
                  <div key={prod.id} className={styles.stepRow}>
                    <ProductBottle
                      style={prod.bottleStyle}
                      tone={prod.bottleTone}
                      accentColor={prod.accentColor}
                      volume={prod.volume}
                      usageCount={prod.usageCount}
                      scale="sm"
                    />
                    <div className={styles.stepCopy}>
                      <strong className={styles.stepTitle}>{prod.name}</strong>
                      <span className={styles.stepMeta}>
                        {prod.activeIngredient || prod.category}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant={prod.isShared ? 'primary' : 'secondary'}
                      disabled={togglingProductId === prod.id}
                      onClick={() => handleToggleShare(prod)}
                    >
                      {prod.isShared ? 'Compartilhado' : 'Compartilhar'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      <Sheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Adicionar à Bancada Compartilhada"
      >
        <form onSubmit={handleAddConnection} className={styles.sheetStack}>
          <div className={styles.segmented}>
            <button
              type="button"
              className={`${styles.segBtn} ${addMode === 'hub_code' ? styles.segActive : ''}`}
              onClick={() => setAddMode('hub_code')}
            >
              Código / Usuário Hub
            </button>
            <button
              type="button"
              className={`${styles.segBtn} ${addMode === 'manual' ? styles.segActive : ''}`}
              onClick={() => setAddMode('manual')}
            >
              Perfil Manual
            </button>
          </div>

          {addMode === 'hub_code' ? (
            <Input
              id="friend-hub-code"
              label="Código AVN-... ou @username do Hub"
              placeholder="Ex.: AVN-MARIA ou maria"
              value={inviteOrUsername}
              onChange={(e) => setInviteOrUsername(e.target.value)}
              required
            />
          ) : (
            <>
              <Input
                id="friend-manual-name"
                label="Nome da pessoa"
                placeholder="Ex.: Rafaela"
                value={friendName}
                onChange={(e) => setFriendName(e.target.value)}
                required
              />
              <Select
                id="friend-skin-type"
                label="Tipo de pele dela"
                value={friendSkinType}
                onChange={(e) => setFriendSkinType(e.target.value as SkinType)}
              >
                <option value="mista">Mista</option>
                <option value="oleosa">Oleosa</option>
                <option value="seca">Seca</option>
                <option value="sensivel">Sensível</option>
                <option value="normal">Normal</option>
              </Select>
            </>
          )}

          <Input
            id="friend-notes"
            label="Observações (opcional)"
            placeholder="Ex.: Divide protetor solar e hidratante corporal"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className={styles.rowBetween}>
            <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Conectando...' : 'Salvar Conexão'}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
