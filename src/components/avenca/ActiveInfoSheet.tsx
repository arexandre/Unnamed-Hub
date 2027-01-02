'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FlaskConical, Search, Sparkles } from 'lucide-react';
import {
  ACTIVES_COMPENDIUM,
  ACTIVES_LIST,
  findActiveIngredient,
  type ActiveCompatibilityContext,
  type ActiveIngredientId,
} from '@/core/avenca/activesCompendium';
import { evaluateActivesPair } from '@/core/avenca/interactionMatrix';
import { Input, Select } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import styles from './Avenca.module.scss';

export interface ActiveInfoSheetProps {
  open: boolean;
  onClose: () => void;
  initialActiveId?: string | null;
  profileContext?: ActiveCompatibilityContext;
}

export function ActiveInfoSheet({
  open,
  onClose,
  initialActiveId,
  profileContext = { skinType: 'mista' },
}: ActiveInfoSheetProps) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<ActiveIngredientId>('niacinamida');
  const [pairA, setPairA] = useState<ActiveIngredientId>('retinol');
  const [pairB, setPairB] = useState<ActiveIngredientId>('acido_glicolico');

  useEffect(() => {
    if (!open || !initialActiveId) return;
    const found = findActiveIngredient(initialActiveId);
    if (found) {
      setSelectedId(found.id);
      setPairA(found.id);
    }
  }, [open, initialActiveId]);

  const filteredActives = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return ACTIVES_LIST;
    return ACTIVES_LIST.filter(
      (a) =>
        a.name.toLowerCase().includes(clean) ||
        a.category.toLowerCase().includes(clean) ||
        a.aliases.some((al) => al.toLowerCase().includes(clean))
    );
  }, [query]);

  const active = ACTIVES_COMPENDIUM[selectedId] ?? ACTIVES_LIST[0];
  const pairEvaluation = useMemo(() => evaluateActivesPair(pairA, pairB), [pairA, pairB]);

  return (
    <Sheet open={open} onClose={onClose} title="Compêndio Farmacológico (16 Ativos)">
      <div className={styles.stack}>
        <div className={styles.rowGap2}>
          <Search size={15} strokeWidth={1.75} aria-hidden="true" />
          <div style={{ flex: 1 }}>
            <Input
              id="active-search"
              placeholder="Buscar ativo (ex.: retinol, niacinamida, azelaico...)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.chipStrip}>
          {filteredActives.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${styles.chip} ${active.id === item.id ? styles.chipActive : ''}`}
              onClick={() => {
                setSelectedId(item.id);
                setPairA(item.id);
              }}
            >
              {item.name}
            </button>
          ))}
        </div>

        <div className={styles.heroCard}>
          <div className={styles.rowBetween}>
            <span className={styles.personaBadge}>
              {active.guardian} · {active.idealTurn}
            </span>
            <span
              className={
                active.intensityLevel === 3
                  ? styles.badgeAlert
                  : active.intensityLevel === 2
                  ? styles.badgeWarn
                  : styles.badgeOk
              }
            >
              Nível {active.intensityLevel}
              {active.photosensitive ? ' · Fotossensível' : ''}
            </span>
          </div>

          <strong className={styles.stepTitle}>{active.canonicalLabel}</strong>
          <span className={styles.stepMeta}>{active.category}</span>

          <p className={styles.statusNote}>
            <strong>Função:</strong> {active.mainFunction}
          </p>
          <p className={styles.statusNote}>
            <strong>pH &amp; Mecanismo:</strong> {active.phRange} — {active.mechanism}
          </p>
          <p className={styles.statusNote}>
            <strong>Como age:</strong> {active.howItWorks}
          </p>
          <p className={styles.statusNote}>
            <strong>Indicação ({active.indicatedSkinTypesLabel}):</strong>{' '}
            {active.whyCompatible(profileContext)}
          </p>
          <p className={styles.statusNote}>
            <strong>Pós-lâmina / Barba:</strong> {active.barbaCaution}
          </p>

          {active.oxidationAlert ? (
            <div className={styles.guardBanner}>
              <span>
                <strong>Alerta de Oxidação:</strong> {active.oxidationAlert}
              </span>
            </div>
          ) : null}

          <div className={styles.statusNote}>
            <strong>Sinergias:</strong> {active.synergiesWith.join(' · ')}
          </div>
          <div className={styles.statusNote}>
            <strong>Evitar no mesmo turno:</strong> {active.avoidSameTurnWith.join(' · ')}
          </div>
        </div>

        <div className={styles.heroCard}>
          <div className={styles.rowGap2}>
            <FlaskConical size={16} strokeWidth={1.75} aria-hidden="true" />
            <strong className={styles.stepTitle}>Simulador de Interações Químicas</strong>
          </div>

          <div className={styles.matrixPairGrid}>
            <Select
              id="matrix-a"
              label="Ativo A"
              value={pairA}
              onChange={(e) => setPairA(e.target.value as ActiveIngredientId)}
            >
              {ACTIVES_LIST.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            <Select
              id="matrix-b"
              label="Ativo B"
              value={pairB}
              onChange={(e) => setPairB(e.target.value as ActiveIngredientId)}
            >
              {ACTIVES_LIST.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>

          <div
            className={`${styles.guardBanner} ${
              pairEvaluation.relation === 'conflict'
                ? styles.guardBannerAlert
                : pairEvaluation.relation === 'synergy'
                ? styles.guardBannerOk
                : ''
            }`}
          >
            <Sparkles size={15} strokeWidth={1.75} aria-hidden="true" />
            <div className={styles.stack} style={{ gap: 4 }}>
              <strong>{pairEvaluation.summary}</strong>
              <span>{pairEvaluation.biologicalExplanation}</span>
              <span>
                <strong>Protocolo:</strong> {pairEvaluation.protocolAdvice}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
