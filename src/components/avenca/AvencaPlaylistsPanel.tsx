'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { detectPlaylistChemicalConflicts } from '@/core/avenca/interactionMatrix';
import type {
  AvencaPlaylist,
  AvencaProductFull,
  AvencaProfileState,
} from '@/core/avenca/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { ProductBottle } from './ProductBottle';
import styles from './Avenca.module.scss';

type ScopeFilter = 'all' | 'face' | 'body' | 'full';

export interface AvencaPlaylistsPanelProps {
  profile: AvencaProfileState;
  products: AvencaProductFull[];
  playlists: AvencaPlaylist[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
  onActivateAndOpenPlayer: (playlistId: string) => Promise<void> | void;
}

export function AvencaPlaylistsPanel({
  profile,
  products,
  playlists,
  onRefresh,
  onNotify,
  onActivateAndOpenPlayer,
}: AvencaPlaylistsPanelProps) {
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<AvencaPlaylist | null>(null);

  const [plName, setPlName] = useState('');
  const [plSubtitle, setPlSubtitle] = useState('');
  const [plScope, setPlScope] = useState<'face' | 'body' | 'full'>('face');
  const [plTurn, setPlTurn] = useState<'morning' | 'night' | 'any'>('any');
  const [plProductIds, setPlProductIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const activeProducts = useMemo(
    () => products.filter((p) => p.status !== 'archived' && !p.quarantined),
    [products]
  );
  const productById = useMemo(
    () => new Map(activeProducts.map((p) => [p.id, p])),
    [activeProducts]
  );

  const filteredPlaylists = useMemo(() => {
    if (scopeFilter === 'all') return playlists;
    return playlists.filter((pl) => pl.scope === scopeFilter);
  }, [playlists, scopeFilter]);

  const liveConflicts = useMemo(() => {
    const selected = plProductIds
      .map((id) => productById.get(id))
      .filter((p): p is AvencaProductFull => Boolean(p));
    return detectPlaylistChemicalConflicts(selected);
  }, [plProductIds, productById]);

  function openNew() {
    setEditing(null);
    setPlName('');
    setPlSubtitle('');
    setPlScope('face');
    setPlTurn('any');
    setPlProductIds([]);
    setSheetOpen(true);
  }

  function openEdit(pl: AvencaPlaylist) {
    setEditing(pl);
    setPlName(pl.name);
    setPlSubtitle(pl.subtitle);
    setPlScope(pl.scope);
    setPlTurn(pl.recommendedTurn);
    setPlProductIds(pl.productIds.filter((id) => productById.has(id)));
    setSheetOpen(true);
  }

  function toggleProductInPlaylist(pid: string) {
    setPlProductIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
  }

  function moveProductInPlaylist(idx: number, delta: -1 | 1) {
    const target = idx + delta;
    if (target < 0 || target >= plProductIds.length) return;
    setPlProductIds((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }

  async function handleSavePlaylist(e: React.FormEvent) {
    e.preventDefault();
    if (!plName.trim() || saving) return;
    setSaving(true);
    try {
      const url = editing
        ? `/api/avenca/playlists/${encodeURIComponent(editing.id)}`
        : '/api/avenca/playlists';
      const res = await fetch(url, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: plName.trim(),
          subtitle: plSubtitle.trim(),
          scope: plScope,
          recommendedTurn: plTurn,
          productIds: plProductIds,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotify(json.error ?? 'Erro ao salvar playlist.', 'alert');
        return;
      }
      setSheetOpen(false);
      onNotify(editing ? 'Playlist atualizada.' : 'Playlist criada.');
      await onRefresh();
    } catch {
      onNotify('Sem conexão ao salvar playlist.', 'alert');
    } finally {
      setSaving(false);
    }
  }

  async function handleActivate(playlistId: string | null) {
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activePlaylistId: playlistId }),
      });
      if (res.ok) {
        onNotify(playlistId ? 'Playlist ativada para o turno.' : 'Playlist desativada.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao ativar playlist.', 'alert');
    }
  }

  async function handleDelete(playlistId: string) {
    try {
      const res = await fetch(`/api/avenca/playlists/${encodeURIComponent(playlistId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        onNotify('Playlist excluída.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao excluir playlist.', 'alert');
    }
  }

  return (
    <div className={styles.stack}>
      <div className={styles.rowBetween}>
        <div className={styles.chipStrip}>
          {(
            [
              ['all', 'Todas'],
              ['face', 'Facial'],
              ['body', 'Corporal'],
              ['full', 'Completa'],
            ] as [ScopeFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`${styles.chip} ${scopeFilter === key ? styles.chipActive : ''}`}
              onClick={() => setScopeFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <Button size="sm" variant="primary" onClick={openNew}>
          <Plus size={15} strokeWidth={2} aria-hidden="true" />
          <span>Nova Playlist</span>
        </Button>
      </div>

      {filteredPlaylists.length === 0 ? (
        <EmptyState
          title="Nenhuma playlist neste escopo"
          description="Monte combinações temáticas (ex.: Skin Cycling Noite, Manhã Araci, Barreira SOS) com detector químico ao vivo."
          action={
            <Button variant="primary" onClick={openNew}>
              + Criar primeira Playlist
            </Button>
          }
        />
      ) : (
        <div className={styles.productsGrid}>
          {filteredPlaylists.map((pl) => {
            const isActive = profile.activePlaylistId === pl.id;
            const items = pl.productIds
              .map((id) => productById.get(id))
              .filter((p): p is AvencaProductFull => Boolean(p));
            const report = detectPlaylistChemicalConflicts(items);

            return (
              <Card key={pl.id} compact>
                <div className={styles.stack}>
                  <div className={styles.rowBetween}>
                    <div className={styles.stepCopy}>
                      <span className={styles.stepTitle}>{pl.name}</span>
                      <span className={styles.stepMeta}>
                        {pl.scope === 'face'
                          ? 'Facial'
                          : pl.scope === 'body'
                          ? 'Corporal'
                          : 'Completa'}{' '}
                        ·{' '}
                        {pl.recommendedTurn === 'morning'
                          ? 'Manhã (Araci)'
                          : pl.recommendedTurn === 'night'
                          ? 'Noite (Jaci)'
                          : 'Qualquer turno'}{' '}
                        · {items.length} frasco(s)
                      </span>
                    </div>
                    {isActive ? (
                      <span className={styles.badgeOk}>
                        <Check size={11} /> Ativa
                      </span>
                    ) : null}
                  </div>

                  {pl.subtitle ? <p className={styles.stepNote}>{pl.subtitle}</p> : null}

                  {items.length > 0 ? (
                    <div className={styles.rowGap2}>
                      {items.map((prod) => (
                        <span key={prod.id} title={prod.name}>
                          <ProductBottle
                            style={prod.bottleStyle}
                            tone={prod.bottleTone}
                            accentColor={prod.accentColor}
                            volume={prod.volume}
                            usageCount={prod.usageCount}
                            size={28}
                          />
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {report.hasConflicts ? (
                    <div className={`${styles.guardBanner} ${styles.guardBannerAlert}`}>
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>{report.conflicts[0].title}</span>
                    </div>
                  ) : report.hasCautions ? (
                    <div className={styles.guardBanner}>
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>{report.cautions[0].title}</span>
                    </div>
                  ) : null}

                  <div className={styles.productActions}>
                    <Button
                      size="sm"
                      variant={isActive ? 'secondary' : 'primary'}
                      onClick={() => void handleActivate(isActive ? null : pl.id)}
                    >
                      {isActive ? 'Desativar' : 'Ativar no Hoje'}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void onActivateAndOpenPlayer(pl.id)}
                    >
                      <Play size={13} />
                      <span>Iniciar</span>
                    </Button>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      onClick={() => openEdit(pl)}
                    >
                      <Pencil size={12} />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
                      onClick={() => void handleDelete(pl.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? 'Editar Playlist' : 'Nova Playlist Avenca'}
      >
        <form onSubmit={(e) => void handleSavePlaylist(e)} className={styles.stack}>
          <Input
            id="pl-name"
            label="Nome da Playlist"
            placeholder="Ex.: Noite Renovadora (Mandélico)"
            value={plName}
            onChange={(e) => setPlName(e.target.value)}
            required
          />
          <Input
            id="pl-sub"
            label="Subtítulo / Foco (opc.)"
            placeholder="Ex.: Controle de poros sem irritar o queixo"
            value={plSubtitle}
            onChange={(e) => setPlSubtitle(e.target.value)}
          />

          <div className={styles.formGrid2}>
            <Select
              id="pl-scope"
              label="Escopo"
              value={plScope}
              onChange={(e) => setPlScope(e.target.value as 'face' | 'body' | 'full')}
            >
              <option value="face">Facial</option>
              <option value="body">Corporal</option>
              <option value="full">Completa</option>
            </Select>
            <Select
              id="pl-turn"
              label="Turno ideal"
              value={plTurn}
              onChange={(e) => setPlTurn(e.target.value as 'morning' | 'night' | 'any')}
            >
              <option value="any">Qualquer turno</option>
              <option value="morning">Manhã (Araci)</option>
              <option value="night">Noite (Jaci)</option>
            </Select>
          </div>

          {liveConflicts.hasConflicts ? (
            <div className={`${styles.guardBanner} ${styles.guardBannerAlert}`}>
              <AlertTriangle size={15} aria-hidden="true" />
              <div className={styles.stack} style={{ gap: 4 }}>
                <strong>Conflito Químico Detectado</strong>
                {liveConflicts.conflicts.map((c, idx) => (
                  <span key={idx}>{c.detail}</span>
                ))}
              </div>
            </div>
          ) : liveConflicts.hasCautions ? (
            <div className={styles.guardBanner}>
              <AlertTriangle size={15} aria-hidden="true" />
              <div className={styles.stack} style={{ gap: 4 }}>
                <strong>Atenção de pH / Camadas</strong>
                {liveConflicts.cautions.map((c, idx) => (
                  <span key={idx}>{c.detail}</span>
                ))}
              </div>
            </div>
          ) : null}

          <div>
            <span className={styles.fieldLabel}>Selecionar frascos da Bancada</span>
            {activeProducts.length === 0 ? (
              <p className={styles.statusNote}>
                Cadastre produtos na Bancada antes de montar uma playlist.
              </p>
            ) : (
              <div className={styles.chipStrip}>
                {activeProducts.map((prod) => {
                  const chosen = plProductIds.includes(prod.id);
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      className={`${styles.chip} ${chosen ? styles.chipActive : ''}`}
                      onClick={() => toggleProductInPlaylist(prod.id)}
                    >
                      {prod.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {plProductIds.length > 0 ? (
            <div className={styles.stepList}>
              {plProductIds.map((pid, idx) => {
                const prod = productById.get(pid);
                if (!prod) return null;
                return (
                  <div key={pid} className={styles.turnoRow}>
                    <div className={styles.rowGap2}>
                      <ProductBottle
                        style={prod.bottleStyle}
                        tone={prod.bottleTone}
                        accentColor={prod.accentColor}
                        size={26}
                      />
                      <span className={styles.stepMeta}>
                        {idx + 1}. {prod.name}
                      </span>
                    </div>
                    <div className={styles.rowGap2}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        disabled={idx === 0}
                        onClick={() => moveProductInPlaylist(idx, -1)}
                        aria-label="Subir"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        disabled={idx === plProductIds.length - 1}
                        onClick={() => moveProductInPlaylist(idx, 1)}
                        aria-label="Descer"
                      >
                        <ArrowDown size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          <Button type="submit" variant="primary" fullWidth disabled={saving}>
            {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar Playlist'}
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
