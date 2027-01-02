'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FlaskConical, Sparkles } from 'lucide-react';
import {
  ACTIVES_COMPENDIUM,
  findActiveIngredient,
  type ActiveCompatibilityContext,
  type ActiveIngredientId,
} from '@/core/avenca/activesCompendium';
import { evaluateActivesPair } from '@/core/avenca/interactionMatrix';
import { Sheet } from '@/components/ui/Sheet';
import { ActiveIngredientPicker } from './ActiveIngredientPicker';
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

  const active = ACTIVES_COMPENDIUM[selectedId] ?? ACTIVES_COMPENDIUM.niacinamida;
  const pairEvaluation = useMemo(() => evaluateActivesPair(pairA, pairB), [pairA, pairB]);

  return (
    <Sheet open={open} onClose={onClose} title="Compêndio de Ativos">
      <div className={styles.stack}>
        <ActiveIngredientPicker
          id="active-lookup"
          label="Buscar ativo"
          mode="single"
          selectedIds={[selectedId]}
          placeholder="Buscar por nome, apelido ou função..."
          onChange={(nextIds) => {
            const first = nextIds[0] as ActiveIngredientId | undefined;
            if (first && ACTIVES_COMPENDIUM[first]) {
              setSelectedId(first);
              setPairA(first);
            }
          }}
        />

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
              {active.intensityLevel === 3
                ? 'Forte'
                : active.intensityLevel === 2
                ? 'Moderado'
                : 'Suave'}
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
            <ActiveIngredientPicker
              id="matrix-a"
              label="Ativo A"
              mode="single"
              compact
              selectedIds={[pairA]}
              placeholder="Escolher ativo A..."
              onChange={(nextIds) => {
                const first = nextIds[0] as ActiveIngredientId | undefined;
                if (first && ACTIVES_COMPENDIUM[first]) setPairA(first);
              }}
            />
            <ActiveIngredientPicker
              id="matrix-b"
              label="Ativo B"
              mode="single"
              compact
              selectedIds={[pairB]}
              placeholder="Escolher ativo B..."
              onChange={(nextIds) => {
                const first = nextIds[0] as ActiveIngredientId | undefined;
                if (first && ACTIVES_COMPENDIUM[first]) setPairB(first);
              }}
            />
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
