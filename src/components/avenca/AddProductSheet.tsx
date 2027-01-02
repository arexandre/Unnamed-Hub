'use client';

import React, { useEffect, useState } from 'react';
import { ACTIVES_LIST } from '@/core/avenca/activesCompendium';
import type {
  AvencaProductFull,
  BodyZone,
  PaoMonths,
  UsagePeriod,
} from '@/core/avenca/types';
import {
  AVENCA_BOTTLE_STYLES,
  AVENCA_BOTTLE_TONES,
  AVENCA_CATEGORIES,
  type AvencaBottleStyle,
  type AvencaBottleTone,
  type AvencaProductCategory,
} from '@/core/sprint4/avenca';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { ProductBottle } from './ProductBottle';
import styles from './Avenca.module.scss';

const BOTTLE_ACCENT_SWATCHES: readonly { label: string; hex: string | null }[] = [
  { label: 'Padrão', hex: null },
  { label: 'Cobalto', hex: '#1248C8' },
  { label: 'Botânico', hex: '#2F6F4E' },
  { label: 'Âmbar', hex: '#C7852B' },
  { label: 'Cereja', hex: '#C82E42' },
  { label: 'Lavanda', hex: '#6D3B7D' },
  { label: 'Marinho', hex: '#1F3A5F' },
  { label: 'Terracota', hex: '#B85D3B' },
];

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
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<AvencaProductCategory>('serum');
  const [bottleStyle, setBottleStyle] = useState<AvencaBottleStyle>('dropper');
  const [bottleTone, setBottleTone] = useState<AvencaBottleTone>('cobalt');
  const [accentColor, setAccentColor] = useState<string | null>(null);
  const [volume, setVolume] = useState('30ml');
  const [bodyZone, setBodyZone] = useState<BodyZone>('face');
  const [keyActives, setKeyActives] = useState<string[]>([]);
  const [intensityMode, setIntensityMode] = useState<'1' | '2' | '3' | 'ai'>('1');
  const [waitTimeSeconds, setWaitTimeSeconds] = useState('0');
  const [usagePeriod, setUsagePeriod] = useState<UsagePeriod[]>(['daily']);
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
    if (editingProduct) {
      setName(editingProduct.name);
      setBrand(editingProduct.brand);
      setCategory(editingProduct.category);
      setBottleStyle(editingProduct.bottleStyle);
      setBottleTone(editingProduct.bottleTone);
      setAccentColor(editingProduct.accentColor);
      setVolume(editingProduct.volume || '30ml');
      setBodyZone(editingProduct.bodyZone);
      setKeyActives(editingProduct.keyActives);
      setIntensityMode(
        editingProduct.intensityPendingAi
          ? 'ai'
          : (String(editingProduct.intensityLevel) as '1' | '2' | '3')
      );
      setWaitTimeSeconds(String(editingProduct.waitTimeSeconds));
      setUsagePeriod(editingProduct.usagePeriod.length ? editingProduct.usagePeriod : ['daily']);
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
      setBottleTone('cobalt');
      setAccentColor(null);
      setVolume('30ml');
      setBodyZone('face');
      setKeyActives([]);
      setIntensityMode('1');
      setWaitTimeSeconds('0');
      setUsagePeriod(['daily']);
      setPaoMonths(12);
      setOpenedAt(logicalToday);
      setExpiresAt('');
      setInRoutine(true);
      setIsHolyGrail(false);
      setIsShared(false);
      setNotes('');
    }
  }, [open, editingProduct, logicalToday]);

  function toggleActive(id: string) {
    setKeyActives((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 6)
    );
  }

  function togglePeriod(period: UsagePeriod) {
    setUsagePeriod((prev) => {
      if (prev.includes(period)) {
        const next = prev.filter((p) => p !== period);
        return next.length > 0 ? next : prev;
      }
      return [...prev, period];
    });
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
        bottleTone,
        accentColor,
        volume: volume.trim() || '30ml',
        bodyZone,
        keyActives,
        intensityLevel: intensityMode === 'ai' ? 1 : Number(intensityMode),
        intensityPendingAi: intensityMode === 'ai',
        waitTimeSeconds: Math.max(0, Math.round(Number(waitTimeSeconds) || 0)),
        usagePeriod,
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
      <form onSubmit={(e) => void handleSubmit(e)} className={styles.stack}>
        <div className={styles.previewBanner}>
          <ProductBottle
            style={bottleStyle}
            tone={bottleTone}
            accentColor={accentColor}
            volume={volume}
            usageCount={editingProduct?.usageCount ?? 0}
            scale="md"
            label={name}
          />
          <div className={styles.stepCopy}>
            <span className={styles.stepTitle}>{name.trim() || 'Prévia do frasco'}</span>
            <span className={styles.stepMeta}>
              {brand.trim() ? `${brand.trim()} · ` : ''}
              {volume || '30ml'} · PAO {paoMonths}M
            </span>
          </div>
        </div>

        <div className={styles.formGrid2}>
          <Input
            id="avp-name"
            label="Nome"
            placeholder="Ex.: Sérum Niacinamida 5%"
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

        <div className={styles.formGrid2}>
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

        <div className={styles.formGrid2}>
          <Select
            id="avp-style"
            label="Formato do frasco"
            value={bottleStyle}
            onChange={(e) => setBottleStyle(e.target.value as AvencaBottleStyle)}
          >
            {AVENCA_BOTTLE_STYLES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </Select>
          <Select
            id="avp-tone"
            label="Tom base"
            value={bottleTone}
            onChange={(e) => setBottleTone(e.target.value as AvencaBottleTone)}
          >
            {AVENCA_BOTTLE_TONES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <span className={styles.fieldLabel}>Cor personalizada do frasco</span>
          <div className={styles.swatchRow}>
            {BOTTLE_ACCENT_SWATCHES.map((sw) => {
              const selected = accentColor === sw.hex;
              return (
                <button
                  key={sw.label}
                  type="button"
                  title={sw.label}
                  aria-label={`Cor ${sw.label}`}
                  className={`${styles.swatchBtn} ${selected ? styles.swatchBtnActive : ''}`}
                  style={{
                    backgroundColor: sw.hex ?? 'var(--bg-subtle)',
                  }}
                  onClick={() => setAccentColor(sw.hex)}
                />
              );
            })}
          </div>
        </div>

        <div className={styles.formGrid2}>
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

        <div>
          <span className={styles.fieldLabel}>Princípios ativos (16 canônicos)</span>
          <div className={styles.chipStrip}>
            {ACTIVES_LIST.map((act) => {
              const active = keyActives.includes(act.id);
              return (
                <button
                  key={act.id}
                  type="button"
                  className={`${styles.chip} ${active ? styles.chipActive : ''}`}
                  onClick={() => toggleActive(act.id)}
                >
                  {act.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.formGrid2}>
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

        <div>
          <span className={styles.fieldLabel}>Turnos de uso</span>
          <div className={styles.chipStrip}>
            {(
              [
                ['daily', 'Diário'],
                ['morning', 'Manhã (Araci)'],
                ['night', 'Noite (Jaci)'],
                ['weekly', 'Semanal'],
              ] as [UsagePeriod, string][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`${styles.chip} ${usagePeriod.includes(k) ? styles.chipActive : ''}`}
                onClick={() => togglePeriod(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.formGrid2}>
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
