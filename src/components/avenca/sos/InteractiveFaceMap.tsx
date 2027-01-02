'use client';

import React from 'react';
import { Scissors } from 'lucide-react';
import type { FaceZoneKey, FaceZonesMap, FaceZoneState } from '@/core/avenca/types';
import { Button } from '@/components/ui/Button';
import styles from '../Avenca.module.scss';

const ZONE_META: Record<FaceZoneKey, { label: string }> = {
  forehead: { label: 'Testa' },
  eyes: { label: 'Olhos' },
  nose: { label: 'Nariz' },
  cheeks: { label: 'Bochechas' },
  upper_lip: { label: 'Buço' },
  chin_jaw: { label: 'Queixo / Mandíbula' },
  neck: { label: 'Pescoço' },
};

const STATE_ORDER: FaceZoneState[] = ['stable', 'shaved', 'folliculitis', 'dry'];

const STATE_LABEL: Record<FaceZoneState, string> = {
  stable: 'Estável',
  shaved: 'Pós-lâmina (24h)',
  folliculitis: 'Foliculite',
  irritated: 'Irritada',
  dry: 'Ressecada',
  oily: 'Oleosa',
};

function resolveZoneFill(state: FaceZoneState): string {
  switch (state) {
    case 'folliculitis':
    case 'irritated':
      return 'var(--accent-red-soft)';
    case 'shaved':
      return 'var(--brand-accent-soft)';
    case 'dry':
      return 'var(--brand-primary-soft)';
    case 'stable':
    default:
      return 'var(--bg-surface)';
  }
}

function resolveZoneStroke(state: FaceZoneState): string {
  switch (state) {
    case 'folliculitis':
    case 'irritated':
      return 'var(--accent-red)';
    case 'shaved':
      return 'var(--accent-amber)';
    case 'dry':
      return 'var(--brand-primary)';
    case 'stable':
    default:
      return 'var(--border-strong)';
  }
}

export interface InteractiveFaceMapProps {
  faceZones: FaceZonesMap;
  postShaveLockActive: boolean;
  onUpdateZone: (zone: FaceZoneKey, nextState: FaceZoneState) => Promise<void> | void;
  onToggleShavedToday: () => Promise<void> | void;
}

export function InteractiveFaceMap({
  faceZones,
  postShaveLockActive,
  onUpdateZone,
  onToggleShavedToday,
}: InteractiveFaceMapProps) {
  function cycleZone(zone: FaceZoneKey) {
    const current = faceZones[zone] ?? 'stable';
    const idx = STATE_ORDER.indexOf(current);
    const next = STATE_ORDER[(idx + 1) % STATE_ORDER.length];
    void onUpdateZone(zone, next);
  }

  function handleKey(e: React.KeyboardEvent, zone: FaceZoneKey) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      cycleZone(zone);
    }
  }

  const zonesList: Array<{ key: FaceZoneKey }> = [
    { key: 'forehead' },
    { key: 'eyes' },
    { key: 'nose' },
    { key: 'cheeks' },
    { key: 'upper_lip' },
    { key: 'chin_jaw' },
    { key: 'neck' },
  ];

  return (
    <div className={styles.faceMapWrap}>
      <svg
        viewBox="0 0 220 260"
        width={210}
        height={248}
        fill="none"
        aria-label="Mapa Facial Interativo com 7 zonas"
      >
        {/* Neck */}
        <path
          d="M84 196 L136 196 L142 246 L78 246 Z"
          fill={resolveZoneFill(faceZones.neck)}
          stroke={resolveZoneStroke(faceZones.neck)}
          strokeWidth="2"
          className={styles.faceZoneSvg}
          role="button"
          tabIndex={0}
          aria-label={`Pescoço: ${STATE_LABEL[faceZones.neck]}. Pressione Enter para alternar.`}
          onClick={() => cycleZone('neck')}
          onKeyDown={(e) => handleKey(e, 'neck')}
        />

        {/* Base Face Contour */}
        <path
          d="M52 84 C52 34, 168 34, 168 84 L164 148 C160 186, 134 206, 110 206 C86 206, 60 186, 56 148 Z"
          fill="var(--bg-subtle)"
          stroke="var(--text-primary)"
          strokeWidth="2"
        />

        {/* Forehead */}
        <path
          d="M66 64 C74 42, 146 42, 154 64 L154 84 L66 84 Z"
          fill={resolveZoneFill(faceZones.forehead)}
          stroke={resolveZoneStroke(faceZones.forehead)}
          strokeWidth="1.8"
          className={styles.faceZoneSvg}
          role="button"
          tabIndex={0}
          aria-label={`Testa: ${STATE_LABEL[faceZones.forehead]}`}
          onClick={() => cycleZone('forehead')}
          onKeyDown={(e) => handleKey(e, 'forehead')}
        />

        {/* Eyes */}
        <g
          className={styles.faceZoneSvg}
          role="button"
          tabIndex={0}
          aria-label={`Olhos: ${STATE_LABEL[faceZones.eyes]}`}
          onClick={() => cycleZone('eyes')}
          onKeyDown={(e) => handleKey(e, 'eyes')}
        >
          <ellipse
            cx="84"
            cy="102"
            rx="16"
            ry="10"
            fill={resolveZoneFill(faceZones.eyes)}
            stroke={resolveZoneStroke(faceZones.eyes)}
            strokeWidth="1.8"
          />
          <ellipse
            cx="136"
            cy="102"
            rx="16"
            ry="10"
            fill={resolveZoneFill(faceZones.eyes)}
            stroke={resolveZoneStroke(faceZones.eyes)}
            strokeWidth="1.8"
          />
          <circle cx="84" cy="102" r="2.2" fill="var(--text-primary)" />
          <circle cx="136" cy="102" r="2.2" fill="var(--text-primary)" />
        </g>

        {/* Cheeks */}
        <g
          className={styles.faceZoneSvg}
          role="button"
          tabIndex={0}
          aria-label={`Bochechas: ${STATE_LABEL[faceZones.cheeks]}`}
          onClick={() => cycleZone('cheeks')}
          onKeyDown={(e) => handleKey(e, 'cheeks')}
        >
          <ellipse
            cx="74"
            cy="134"
            rx="14"
            ry="16"
            fill={resolveZoneFill(faceZones.cheeks)}
            stroke={resolveZoneStroke(faceZones.cheeks)}
            strokeWidth="1.8"
          />
          <ellipse
            cx="146"
            cy="134"
            rx="14"
            ry="16"
            fill={resolveZoneFill(faceZones.cheeks)}
            stroke={resolveZoneStroke(faceZones.cheeks)}
            strokeWidth="1.8"
          />
        </g>

        {/* Nose */}
        <path
          d="M103 102 L117 102 L121 142 L99 142 Z"
          fill={resolveZoneFill(faceZones.nose)}
          stroke={resolveZoneStroke(faceZones.nose)}
          strokeWidth="1.8"
          className={styles.faceZoneSvg}
          role="button"
          tabIndex={0}
          aria-label={`Nariz: ${STATE_LABEL[faceZones.nose]}`}
          onClick={() => cycleZone('nose')}
          onKeyDown={(e) => handleKey(e, 'nose')}
        />

        {/* Upper lip */}
        <rect
          x="90"
          y="148"
          width="40"
          height="13"
          rx="6"
          fill={resolveZoneFill(faceZones.upper_lip)}
          stroke={resolveZoneStroke(faceZones.upper_lip)}
          strokeWidth="1.8"
          className={styles.faceZoneSvg}
          role="button"
          tabIndex={0}
          aria-label={`Buço: ${STATE_LABEL[faceZones.upper_lip]}`}
          onClick={() => cycleZone('upper_lip')}
          onKeyDown={(e) => handleKey(e, 'upper_lip')}
        />

        {/* Chin / Jaw */}
        <path
          d="M72 166 L148 166 C144 190, 128 202, 110 202 C92 202, 76 190, 72 166 Z"
          fill={resolveZoneFill(faceZones.chin_jaw)}
          stroke={resolveZoneStroke(faceZones.chin_jaw)}
          strokeWidth="2"
          className={styles.faceZoneSvg}
          role="button"
          tabIndex={0}
          aria-label={`Queixo / Mandíbula: ${STATE_LABEL[faceZones.chin_jaw]}`}
          onClick={() => cycleZone('chin_jaw')}
          onKeyDown={(e) => handleKey(e, 'chin_jaw')}
        />

        {/* Subtle folliculitis markers */}
        {faceZones.chin_jaw === 'folliculitis' ? (
          <g aria-hidden="true">
            <circle cx="96" cy="180" r="2.2" fill="var(--accent-red)" />
            <circle cx="110" cy="186" r="2.2" fill="var(--accent-red)" />
            <circle cx="124" cy="179" r="2.2" fill="var(--accent-red)" />
          </g>
        ) : null}
        {faceZones.neck === 'folliculitis' ? (
          <g aria-hidden="true">
            <circle cx="98" cy="218" r="2.2" fill="var(--accent-red)" />
            <circle cx="118" cy="224" r="2.2" fill="var(--accent-red)" />
          </g>
        ) : null}
        {faceZones.cheeks === 'folliculitis' ? (
          <g aria-hidden="true">
            <circle cx="72" cy="134" r="2" fill="var(--accent-red)" />
            <circle cx="148" cy="134" r="2" fill="var(--accent-red)" />
          </g>
        ) : null}
      </svg>

      <div className={styles.chipStrip} style={{ justifyContent: 'center' }}>
        {zonesList.map(({ key }) => {
          const st = faceZones[key] ?? 'stable';
          return (
            <button
              key={key}
              type="button"
              className={`${styles.chip} ${st !== 'stable' ? styles.chipActive : ''}`}
              onClick={() => cycleZone(key)}
            >
              {ZONE_META[key].label}: {STATE_LABEL[st]}
            </button>
          );
        })}
      </div>

      <Button
        size="sm"
        variant={postShaveLockActive ? 'primary' : 'secondary'}
        onClick={() => void onToggleShavedToday()}
      >
        <Scissors size={14} aria-hidden="true" />
        <span>
          {postShaveLockActive
            ? 'Lâmina 24h ativa (clique para liberar)'
            : 'Passei lâmina hoje'}
        </span>
      </Button>
    </div>
  );
}
