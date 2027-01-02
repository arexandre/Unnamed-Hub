'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Moon, Search, Sun, X } from 'lucide-react';
import {
  ACTIVES_COMPENDIUM,
  ACTIVES_LIST,
  type ActiveIngredientId,
} from '@/core/avenca/activesCompendium';
import { deriveBottleToneFromHex } from '@/core/avenca/clinicalEngine';
import {
  searchProductCatalog,
  type CatalogProductEntry,
} from '@/core/avenca/productCatalog';
import type {
  AvencaProductFull,
  BodyZone,
  PaoMonths,
  UsagePeriod,
} from '@/core/avenca/types';
import {
  AVENCA_BOTTLE_STYLES,
  AVENCA_CATEGORIES,
  type AvencaBottleStyle,
  type AvencaProductCategory,
} from '@/core/sprint4/avenca';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { ProductBottle } from './ProductBottle';
import styles from './AddProductSheet.module.scss';

const BOTTLE_COLOR_SWATCHES: readonly { label: string; hex: string }[] = [
  { label: 'Creme', hex: '#F2ECE1' },
  { label: 'Cobalto', hex: '#1248C8' },
  { label: 'Musgo', hex: '#1A3626' },
  { label: 'Âmbar', hex: '#C48B3B' },
  { label: 'Cereja', hex: '#6E2633' },
  { label: 'Lavanda', hex: '#6D3B7D' },
  { label: 'Marinho', hex: '#1F3A5F' },
  { label: 'Terracota', hex: '#B85D3B' },
  { label: 'Rosa suave', hex: '#D98CA3' },
  { label: 'Grafite', hex: '#1E242B' },
];

const BOTTLE_STYLE_SHORT_LABELS: Record<AvencaBottleStyle, string> = {
  dropper: 'Gotas',
  pump: 'Pump',
  tube: 'Bisnaga',
  jar: 'Pote',
  spray: 'Spray',
};

function normalizeSearch(value: string): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeTurnsFromProduct(periods: readonly UsagePeriod[]): Array<'day' | 'night'> {
  const out = new Set<'day' | 'night'>();
  if (periods.includes('daily')) {
    out.add('day');
    out.add('night');
  }
  if (periods.includes('day') || periods.includes('morning')) {
    out.add('day');
  }
  if (periods.includes('night')) {
    out.add('night');
  }
  return [...out];
}

export interface AddProductSheetProps {
  open: boolean;
  onClose: () => void;
  editingProduct: AvencaProductFull | null;
  logicalToday: string;
  onSaved: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function AddProductSheet({
  open,
  onClose,
  editingProduct,
  logicalToday,
  onSaved,
  onError,
}: AddProductSheetProps) {
  // Catalog preset search (only for new products)
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogFocused, setCatalogFocused] = useState(false);
  const [selectedCatalogName, setSelectedCatalogName] = useState<string | null>(null);
  const [dbCatalogItems, setDbCatalogItems] = useState<CatalogProductEntry[]>([]);
  const [externalSkincare, setExternalSkincare] = useState<
    Array<{
      id: string;
      source: 'open_beauty_facts';
      barcode: string | null;
      name: string;
      brand: string;
      volume: string;
      inciRaw: string;
      suggestedActives: ActiveIngredientId[];
    }>
  >([]);
  const [obfSearching, setObfSearching] = useState(false);

  // Actives search
  const [activeQuery, setActiveQuery] = useState('');
  const [activeFocused, setActiveFocused] = useState(false);

  // Product fields
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<AvencaProductCategory>('serum');
  const [bottleStyle, setBottleStyle] = useState<AvencaBottleStyle>('dropper');
  const [accentColor, setAccentColor] = useState<string>('#1248C8');
  const [volume, setVolume] = useState('30ml');
  const [bodyZone, setBodyZone] = useState<BodyZone>('face');
  const [keyActives, setKeyActives] = useState<string[]>([]);
  const [intensityMode, setIntensityMode] = useState<'1' | '2' | '3' | 'ai'>('1');
  const [waitTimeSeconds, setWaitTimeSeconds] = useState('0');
  const [turns, setTurns] = useState<Array<'day' | 'night'>>(['day', 'night']);
  const [paoMonths, setPaoMonths] = useState<PaoMonths>(12);
  const [openedAt, setOpenedAt] = useState(logicalToday);
  const [expiresAt, setExpiresAt] = useState('');
  const [inRoutine, setInRoutine] = useState(true);
  const [isHolyGrail, setIsHolyGrail] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCatalogQuery('');
    setCatalogFocused(false);
    setSelectedCatalogName(null);
    setActiveQuery('');
    setActiveFocused(false);

    if (editingProduct) {
      setName(editingProduct.name);
      setBrand(editingProduct.brand);
      setCategory(editingProduct.category);
      setBottleStyle(editingProduct.bottleStyle);
      setAccentColor(editingProduct.accentColor || '#1248C8');
      setVolume(editingProduct.volume || '30ml');
      setBodyZone(editingProduct.bodyZone);
      setKeyActives(editingProduct.keyActives);
      setIntensityMode(
        editingProduct.intensityPendingAi
          ? 'ai'
          : (String(editingProduct.intensityLevel) as '1' | '2' | '3')
      );
      setWaitTimeSeconds(String(editingProduct.waitTimeSeconds));
      setTurns(normalizeTurnsFromProduct(editingProduct.usagePeriod));
      setPaoMonths(editingProduct.paoMonths);
      setOpenedAt(editingProduct.openedAt ?? logicalToday);
      setExpiresAt(editingProduct.expiresAt ?? '');
      setInRoutine(editingProduct.inRoutine);
      setIsHolyGrail(editingProduct.isHolyGrail);
      setIsShared(editingProduct.isShared);
      setNotes(editingProduct.notes);
    } else {
      setName('');
      setBrand('');
      setCategory('serum');
      setBottleStyle('dropper');
      setAccentColor('#1248C8');
      setVolume('30ml');
      setBodyZone('face');
      setKeyActives([]);
      setIntensityMode('1');
      setWaitTimeSeconds('0');
      setTurns(['day', 'night']);
      setPaoMonths(12);
      setOpenedAt(logicalToday);
      setExpiresAt('');
      setInRoutine(true);
      setIsHolyGrail(false);
      setIsShared(false);
      setNotes('');
    }
  }, [open, editingProduct, logicalToday]);

  const derivedBottleTone = useMemo(
    () => deriveBottleToneFromHex(accentColor),
    [accentColor]
  );

  const catalogSuggestions = useMemo(() => {
    if (!catalogQuery.trim() && !catalogFocused) return [];
    return searchProductCatalog(catalogQuery).slice(0, 6);
  }, [catalogQuery, catalogFocused]);

  const activeSuggestions = useMemo(() => {
    const q = normalizeSearch(activeQuery);
    if (!q && !activeFocused) return [];
    return ACTIVES_LIST.filter((act) => {
      if (keyActives.includes(act.id)) return false;
      if (!q) return true;
      const hay = normalizeSearch(`${act.name} ${act.id} ${act.aliases.join(' ')}`);
      return hay.includes(q);
    }).slice(0, 5);
  }, [activeQuery, activeFocused, keyActives]);

  function applyCatalogPreset(entry: CatalogProductEntry) {
    setName(entry.name);
    setBrand(entry.brand);
    setCategory(entry.category);
    setBodyZone(entry.bodyZone);
    setVolume(entry.volume);
    setBottleStyle(entry.bottleStyle);
    setAccentColor(entry.accentColor);
    setKeyActives([...entry.keyActives]);
    setIntensityMode(String(entry.intensityLevel) as '1' | '2' | '3');
    setTurns([...entry.turns]);
    setPaoMonths(entry.paoMonths);
    setWaitTimeSeconds(String(entry.waitTimeSeconds));
    setSelectedCatalogName(`${entry.brand} · ${entry.name}`);
    setCatalogQuery('');
    setCatalogFocused(false);
  }

  function clearCatalogPreset() {
    setSelectedCatalogName(null);
    setCatalogQuery('');
    setName('');
    setBrand('');
    setCategory('serum');
    setBodyZone('face');
    setVolume('30ml');
    setBottleStyle('dropper');
    setAccentColor('#1248C8');
    setKeyActives([]);
    setIntensityMode('1');
    setTurns(['day', 'night']);
    setPaoMonths(12);
    setWaitTimeSeconds('0');
  }

  function addActive(id: string) {
    setKeyActives((prev) => (prev.includes(id) ? prev : [...prev, id].slice(0, 6)));
    setActiveQuery('');
    setActiveFocused(false);
  }

  function removeActive(id: string) {
    setKeyActives((prev) => prev.filter((x) => x !== id));
  }

  function toggleTurn(turn: 'day' | 'night') {
    setTurns((prev) =>
      prev.includes(turn) ? prev.filter((t) => t !== turn) : [...prev, turn]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const url = editingProduct
        ? `/api/avenca/products/${encodeURIComponent(editingProduct.id)}`
        : '/api/avenca/products';
      const payload = {
        name: name.trim(),
        brand: brand.trim(),
        category,
        bottleStyle,
        bottleTone: derivedBottleTone,
        accentColor,
        volume: volume.trim() || '30ml',
        bodyZone,
        keyActives,
        intensityLevel: intensityMode === 'ai' ? 1 : Number(intensityMode),
        intensityPendingAi: intensityMode === 'ai',
        waitTimeSeconds: Math.max(0, Math.round(Number(waitTimeSeconds) || 0)),
        usagePeriod: turns,
        paoMonths,
        openedAt: openedAt || null,
        expiresAt: expiresAt || null,
        inRoutine,
        isHolyGrail,
        isShared,
        notes: notes.trim(),
      };
      const res = await fetch(url, {
        method: editingProduct ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onError(json.error ?? 'Erro ao salvar produto.');
        return;
      }
      onClose();
      await onSaved(
        editingProduct ? 'Produto atualizado na Bancada.' : 'Produto adicionado à Bancada.'
      );
    } catch {
      onError('Sem conexão ao salvar produto.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editingProduct ? 'Editar produto' : 'Novo produto na Bancada'}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className={styles.form}>
        {!editingProduct ? (
          <div className={styles.catalogBox}>
            <div className={styles.catalogHeader}>
              <span className={styles.catalogTitle}>
                Preencher de produto pronto (opcional)
              </span>
              {selectedCatalogName ? (
                <button
                  type="button"
                  className={styles.clearBtn}
                  onClick={clearCatalogPreset}
                >
                  Limpar seleção
                </button>
              ) : null}
            </div>

            {selectedCatalogName ? (
              <p className={styles.fieldHint}>
                Preenchido com: <strong>{selectedCatalogName}</strong> (você pode editar qualquer
                campo abaixo).
              </p>
            ) : (
              <>
                <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
                  <div style={{ flex: 1 }}>
                    <Input
                      id="avp-catalog-search"
                      placeholder="Buscar ex.: Principia, Creamy, CeraVe, ou cód. barras..."
                      value={catalogQuery}
                      onFocus={() => setCatalogFocused(true)}
                      onChange={(e) => setCatalogQuery(e.target.value)}
                    />
                  </div>
                  <Button
                    size="sm"
                    type="button"
                    variant="secondary"
                    disabled={obfSearching || !catalogQuery.trim()}
                    onClick={() => {
                      if (!catalogQuery.trim()) return;
                      setObfSearching(true);
                      void fetch(
                        `/api/catalogs/skincare?q=${encodeURIComponent(catalogQuery.trim())}&includeExternal=1`
                      )
                        .then((r) => r.json())
                        .then((j: { ok?: boolean; items?: CatalogProductEntry[]; external?: typeof externalSkincare }) => {
                          if (j.ok) {
                            if (Array.isArray(j.items)) setDbCatalogItems(j.items);
                            if (Array.isArray(j.external)) setExternalSkincare(j.external);
                          }
                        })
                        .finally(() => setObfSearching(false));
                    }}
                  >
                    <Search size={13} aria-hidden="true" />
                    {obfSearching ? 'Buscando...' : 'Buscar fora / cód. barras'}
                  </Button>
                </div>
                {externalSkincare.length > 0 ? (
                  <div className={styles.dropdownList} role="listbox" aria-label="Open Beauty Facts">
                    {externalSkincare.map((ext) => (
                      <button
                        key={ext.id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        className={styles.dropdownItem}
                        onClick={() => {
                          setName(ext.name);
                          setBrand(ext.brand);
                          setVolume(ext.volume || '30ml');
                          setKeyActives(ext.suggestedActives.slice(0, 6));
                          setSelectedCatalogName(`${ext.brand || 'OBF'} · ${ext.name}`);
                          setExternalSkincare([]);
                          setCatalogQuery('');
                          void fetch('/api/catalogs/skincare', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              id: ext.id,
                              source: 'open_beauty_facts',
                              barcode: ext.barcode,
                              name: ext.name,
                              brand: ext.brand,
                              volume: ext.volume,
                              keyActives: ext.suggestedActives,
                              inciRaw: ext.inciRaw,
                            }),
                          }).catch(() => {});
                        }}
                      >
                        <span className={styles.dropdownTitle}>
                          [OBF] {ext.brand ? `${ext.brand} · ` : ''}{ext.name}
                        </span>
                        <span className={styles.dropdownMeta}>
                          {ext.volume} ·{' '}
                          {ext.suggestedActives.length > 0
                            ? ext.suggestedActives
                                .map((id) => ACTIVES_COMPENDIUM[id]?.name ?? id)
                                .join(', ')
                            : 'Sem ativos mapeados (edite abaixo)'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
                {catalogSuggestions.length > 0 ? (
                  <div className={styles.dropdownList} role="listbox" aria-label="Produtos prontos">
                    {catalogSuggestions.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        className={styles.dropdownItem}
                        onClick={() => applyCatalogPreset(entry)}
                      >
                        <span className={styles.dropdownTitle}>
                          {entry.brand} · {entry.name}
                        </span>
                        <span className={styles.dropdownMeta}>
                          {entry.volume} ·{' '}
                          {entry.keyActives.length > 0
                            ? entry.keyActives
                                .map((id) => ACTIVES_COMPENDIUM[id]?.name ?? id)
                                .join(', ')
                            : 'Fórmula suave'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : catalogQuery.trim() ? (
                  <p className={styles.fieldHint}>
                    Não encontrado no catálogo — siga o cadastro manual normalmente abaixo.
                  </p>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        <div className={styles.previewBanner}>
          <ProductBottle
            style={bottleStyle}
            tone={derivedBottleTone}
            accentColor={accentColor}
            volume={volume}
            usageCount={editingProduct?.usageCount ?? 0}
            scale="md"
            label={name}
          />
          <div className={styles.previewCopy}>
            <span className={styles.previewName}>{name.trim() || 'Prévia do frasco'}</span>
            <span className={styles.previewMeta}>
              {brand.trim() ? `${brand.trim()} · ` : ''}
              {volume || '30ml'} · PAO {paoMonths}M
            </span>
          </div>
        </div>

        <div className={styles.grid2}>
          <Input
            id="avp-name"
            label="Nome"
            placeholder="Ex.: Sérum Niacinamida 10%"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            id="avp-brand"
            label="Marca"
            placeholder="Ex.: Principia"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
          />
        </div>

        <div className={styles.grid2}>
          <Select
            id="avp-cat"
            label="Categoria"
            value={category}
            onChange={(e) => setCategory(e.target.value as AvencaProductCategory)}
          >
            {AVENCA_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </Select>
          <Select
            id="avp-zone"
            label="Zona"
            value={bodyZone}
            onChange={(e) => setBodyZone(e.target.value as BodyZone)}
          >
            <option value="face">Rosto</option>
            <option value="body">Corpo</option>
            <option value="face_body">Rosto &amp; Corpo</option>
            <option value="targeted">Específico / Pontual</option>
          </Select>
        </div>

        {/* Seletor visual de Formato do Frasco */}
        <div className={styles.fieldBlock}>
          <span className={styles.fieldLabel}>Formato do frasco</span>
          <div className={styles.styleGrid5} role="radiogroup" aria-label="Formato do frasco">
            {AVENCA_BOTTLE_STYLES.map((st) => {
              const selected = bottleStyle === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`${styles.styleCard} ${selected ? styles.styleCardActive : ''}`}
                  onClick={() => setBottleStyle(st.key)}
                >
                  <ProductBottle
                    style={st.key}
                    tone={derivedBottleTone}
                    accentColor={accentColor}
                    scale="sm"
                  />
                  <span className={styles.styleLabel}>
                    {BOTTLE_STYLE_SHORT_LABELS[st.key]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Seletor unificado de Cor do Frasco */}
        <div className={styles.fieldBlock}>
          <span className={styles.fieldLabel}>Cor do frasco</span>
          <div className={styles.swatchRow}>
            {BOTTLE_COLOR_SWATCHES.map((sw) => {
              const selected = accentColor.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.label}
                  type="button"
                  title={sw.label}
                  aria-label={`Cor ${sw.label}`}
                  className={`${styles.swatchBtn} ${selected ? styles.swatchBtnActive : ''}`}
                  style={{ backgroundColor: sw.hex }}
                  onClick={() => setAccentColor(sw.hex)}
                />
              );
            })}
            <label className={styles.customColorLabel} title="Escolher cor personalizada">
              <input
                type="color"
                aria-label="Cor personalizada do frasco"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
              />
              <span>Outra</span>
            </label>
          </div>
        </div>

        <div className={styles.grid2}>
          <Input
            id="avp-volume"
            label="Volume / Peso"
            placeholder="30ml, 50g..."
            value={volume}
            onChange={(e) => setVolume(e.target.value)}
          />
          <Select
            id="avp-pao"
            label="PAO (após aberto)"
            value={String(paoMonths)}
            onChange={(e) => setPaoMonths(Number(e.target.value) as PaoMonths)}
          >
            <option value="3">3M (3 meses)</option>
            <option value="6">6M (6 meses)</option>
            <option value="12">12M (12 meses)</option>
          </Select>
        </div>

        {/* Princípios Ativos com busca compacta + chips selecionados */}
        <div className={styles.fieldBlock}>
          <span className={styles.fieldLabel}>Princípios ativos</span>
          <Input
            id="avp-active-search"
            placeholder="Buscar ativo (ex.: niacinamida, retinol, glicólico...)"
            value={activeQuery}
            onFocus={() => setActiveFocused(true)}
            onChange={(e) => setActiveQuery(e.target.value)}
          />
          {activeSuggestions.length > 0 ? (
            <div className={styles.dropdownList} role="listbox" aria-label="Sugestões de ativos">
              {activeSuggestions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  className={styles.dropdownItem}
                  onClick={() => addActive(act.id)}
                >
                  <span className={styles.dropdownTitle}>
                    <Search size={12} style={{ display: 'inline', marginRight: 5 }} />
                    {act.name}
                  </span>
                  <span className={styles.dropdownMeta}>
                    {act.category} · Nível {act.intensityLevel}
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {keyActives.length > 0 ? (
            <div className={styles.selectedChips}>
              {keyActives.map((id) => {
                const label =
                  ACTIVES_COMPENDIUM[id as ActiveIngredientId]?.name ?? id;
                return (
                  <button
                    key={id}
                    type="button"
                    className={styles.selectedChip}
                    onClick={() => removeActive(id)}
                    aria-label={`Remover ${label}`}
                  >
                    <span>{label}</span>
                    <X size={13} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          ) : (
            <span className={styles.fieldHint}>
              Nenhum ativo marcado ainda (busque acima para adicionar).
            </span>
          )}
        </div>

        <div className={styles.grid2}>
          <Select
            id="avp-intensity"
            label="Intensidade"
            value={intensityMode}
            onChange={(e) => setIntensityMode(e.target.value as '1' | '2' | '3' | 'ai')}
          >
            <option value="1">Nível 1 · Suave / Barreira</option>
            <option value="2">Nível 2 · Moderado</option>
            <option value="3">Nível 3 · Forte / Renovador</option>
            <option value="ai">Não sei (Consultar IA)</option>
          </Select>
          <Input
            id="avp-wait"
            type="number"
            min={0}
            max={1800}
            label="Pausa absorção (seg)"
            value={waitTimeSeconds}
            onChange={(e) => setWaitTimeSeconds(e.target.value)}
          />
        </div>

        {/* Turnos de uso simplificados: Dia / Noite */}
        <div className={styles.fieldBlock}>
          <span className={styles.fieldLabel}>Turnos de uso</span>
          <div className={styles.turnRow}>
            <button
              type="button"
              aria-pressed={turns.includes('day')}
              className={`${styles.turnBtn} ${turns.includes('day') ? styles.turnBtnActive : ''}`}
              onClick={() => toggleTurn('day')}
            >
              <Sun size={15} aria-hidden="true" />
              <span>Dia</span>
            </button>
            <button
              type="button"
              aria-pressed={turns.includes('night')}
              className={`${styles.turnBtn} ${turns.includes('night') ? styles.turnBtnActive : ''}`}
              onClick={() => toggleTurn('night')}
            >
              <Moon size={15} aria-hidden="true" />
              <span>Noite</span>
            </button>
          </div>
          <span className={styles.fieldHint}>
            Deixe desmarcado se for uso ocasional / sob demanda.
          </span>
        </div>

        {/* Datas empilhadas em 1 coluna no mobile (<640px) */}
        <div className={styles.dateGrid}>
          <Input
            id="avp-opened"
            type="date"
            label="Aberto em"
            value={openedAt}
            onChange={(e) => setOpenedAt(e.target.value)}
          />
          <Input
            id="avp-expires"
            type="date"
            label="Validade impressa (opc.)"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
          />
        </div>

        <Toggle
          checked={inRoutine}
          onChange={setInRoutine}
          label="Ativo na rotina padrão"
          description="Inclui o frasco automaticamente no turno quando nenhuma playlist estiver travada."
        />
        <Toggle
          checked={isHolyGrail}
          onChange={setIsHolyGrail}
          label="Favorito (Holy Grail)"
        />
        <Toggle
          checked={isShared}
          onChange={setIsShared}
          label="Compartilhado com amigos"
        />

        <Textarea
          id="avp-notes"
          label="Observações"
          placeholder="Como aplicar, sensações na pele..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <Button type="submit" variant="primary" fullWidth disabled={saving}>
          {saving ? 'Salvando...' : editingProduct ? 'Salvar alterações' : 'Adicionar à Bancada'}
        </Button>
      </form>
    </Sheet>
  );
}
