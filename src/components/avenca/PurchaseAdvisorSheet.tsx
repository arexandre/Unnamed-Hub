'use client';

import React, { useMemo, useState } from 'react';
import { Bot, Plus, Radar, ShieldAlert, Sparkles } from 'lucide-react';
import { ACTIVES_LIST } from '@/core/avenca/activesCompendium';
import {
  CANDIDATE_TEXTURE_LABELS,
  computeMissingActivesRadar,
  evaluateCandidateProduct,
  type CandidateTexture,
  type DeterministicPurchaseEvaluation,
} from '@/core/avenca/purchaseAdvisor';
import type { AvencaMedication, AvencaProductFull, AvencaProfileState } from '@/core/avenca/types';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import styles from './Avenca.module.scss';

export interface PurchaseAdvisorSheetProps {
  open: boolean;
  onClose: () => void;
  profile: AvencaProfileState;
  products: AvencaProductFull[];
  medications: AvencaMedication[];
  logicalToday: string;
  onAddedToBench: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function PurchaseAdvisorSheet({
  open,
  onClose,
  profile,
  products,
  medications,
  logicalToday,
  onAddedToBench,
  onError,
}: PurchaseAdvisorSheetProps) {
  const [tab, setTab] = useState<'evaluator' | 'radar'>('evaluator');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [texture, setTexture] = useState<CandidateTexture>('aquagel_serum');
  const [actives, setActives] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [aiEval, setAiEval] = useState<DeterministicPurchaseEvaluation | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [adding, setAdding] = useState(false);

  const deterministic = useMemo(() => {
    if (!name.trim() && actives.length === 0) return null;
    return evaluateCandidateProduct({
      candidate: {
        name: name.trim() || 'Produto candidato',
        brand: brand.trim(),
        texture,
        actives,
        notes: notes.trim(),
      },
      profile,
      products,
      medications,
    });
  }, [name, brand, texture, actives, notes, profile, products, medications]);

  const activeEval = aiEval ?? deterministic;

  const missingGaps = useMemo(
    () =>
      computeMissingActivesRadar({
        products,
        skinType: profile.skinType,
        suspectedConditions: profile.suspectedConditions,
      }),
    [products, profile.skinType, profile.suspectedConditions]
  );

  function toggleActive(id: string) {
    setAiEval(null);
    setActives((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 6)
    );
  }

  async function handleAskGemini() {
    if (!name.trim() || aiLoading) return;
    setAiLoading(true);
    try {
      const res = await fetch('/api/avenca/advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          brand: brand.trim(),
          texture,
          actives,
          notes: notes.trim(),
          useAi: true,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        evaluation?: DeterministicPurchaseEvaluation;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.evaluation) {
        onError(json.error ?? 'Falha ao consultar Gemini.');
        return;
      }
      setAiEval(json.evaluation);
    } catch {
      onError('Sem conexão ao consultar Gemini.');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleAddToBench() {
    if (!name.trim() || adding) return;
    setAdding(true);
    try {
      const category = actives.includes('filtros_uv')
        ? 'protetor'
        : actives.some((a) =>
            ['acido_glicolico', 'acido_salicilico', 'acido_mandelico', 'acido_latico'].includes(a)
          )
        ? 'acido'
        : texture === 'creme_denso' || texture === 'locao'
        ? 'hidratante'
        : 'serum';
      const bottleStyle =
        category === 'hidratante' && texture === 'creme_denso'
          ? 'jar'
          : category === 'protetor'
          ? 'tube'
          : 'dropper';
      const res = await fetch('/api/avenca/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          brand: brand.trim(),
          category,
          bottleStyle,
          bottleTone: 'cobalt',
          volume: '30ml',
          bodyZone: 'face',
          keyActives: actives,
          intensityLevel: activeEval?.verdict === 'avoid' ? 3 : 2,
          usagePeriod:
            activeEval?.suggestedTurn === 'Manhã (Araci)'
              ? ['day']
              : activeEval?.suggestedTurn === 'Noite (Jaci)'
              ? ['night']
              : ['day', 'night'],
          openedAt: logicalToday,
          notes: notes.trim(),
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onError(json.error ?? 'Erro ao adicionar produto.');
        return;
      }
      onClose();
      await onAddedToBench('Produto adicionado à Bancada a partir do Consultor.');
    } catch {
      onError('Sem conexão ao adicionar produto.');
    } finally {
      setAdding(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Consultor de Compra & Radar">
      <div className={styles.stack}>
        <div className={styles.segmented} role="tablist" aria-label="Abas do consultor">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'evaluator'}
            className={`${styles.segBtn} ${tab === 'evaluator' ? styles.segActive : ''}`}
            onClick={() => setTab('evaluator')}
          >
            Avaliador (Vale a pena?)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'radar'}
            className={`${styles.segBtn} ${tab === 'radar' ? styles.segActive : ''}`}
            onClick={() => setTab('radar')}
          >
            Radar de Ativos ({missingGaps.length})
          </button>
        </div>

        {tab === 'evaluator' ? (
          <div className={styles.stack}>
            <div className={styles.formGrid2}>
              <Input
                id="adv-name"
                label="Produto candidato"
                placeholder="Ex.: Sérum Glicólico 8%"
                value={name}
                onChange={(e) => {
                  setAiEval(null);
                  setName(e.target.value);
                }}
              />
              <Input
                id="adv-brand"
                label="Marca (opc.)"
                placeholder="Ex.: Creamy"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </div>

            <Select
              id="adv-texture"
              label="Textura"
              value={texture}
              onChange={(e) => {
                setAiEval(null);
                setTexture(e.target.value as CandidateTexture);
              }}
            >
              {Object.entries(CANDIDATE_TEXTURE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </Select>

            <div>
              <span className={styles.fieldLabel}>Ativos declarados</span>
              <div className={styles.chipStrip}>
                {ACTIVES_LIST.map((act) => {
                  const selected = actives.includes(act.id);
                  return (
                    <button
                      key={act.id}
                      type="button"
                      className={`${styles.chip} ${selected ? styles.chipActive : ''}`}
                      onClick={() => toggleActive(act.id)}
                    >
                      {act.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <Textarea
              id="adv-notes"
              label="Observação / concentração"
              placeholder="Ex.: pH 3,5, uso noturno..."
              value={notes}
              onChange={(e) => {
                setAiEval(null);
                setNotes(e.target.value);
              }}
            />

            {activeEval ? (
              <div
                className={`${styles.heroCard} ${
                  activeEval.verdict === 'avoid'
                    ? styles.toneAlert
                    : activeEval.verdict === 'approved'
                    ? styles.toneOk
                    : ''
                }`}
              >
                <div className={styles.rowBetween}>
                  <span
                    className={
                      activeEval.verdict === 'avoid'
                        ? styles.badgeAlert
                        : activeEval.verdict === 'caution'
                        ? styles.badgeWarn
                        : styles.badgeOk
                    }
                  >
                    {activeEval.verdict === 'avoid'
                      ? 'Evitar'
                      : activeEval.verdict === 'caution'
                      ? 'Cautela'
                      : 'Compatível'}
                  </span>
                  <span className={styles.badgeNeutral}>{activeEval.suggestedTurn}</span>
                </div>

                <strong className={styles.stepTitle}>{activeEval.headline}</strong>
                <p className={styles.statusNote}>{activeEval.summary}</p>
                <p className={styles.statusNote}>
                  <strong>Textura:</strong> {activeEval.textureAdvice}
                </p>

                {activeEval.quarantineWarnings.map((q) => (
                  <div key={q.productId} className={`${styles.guardBanner} ${styles.guardBannerAlert}`}>
                    <ShieldAlert size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      <strong>Histórico Incompatível ({q.productName}):</strong> compartilha{' '}
                      {q.sharedActives.join(', ')}. Motivo anterior: {q.reason}
                    </span>
                  </div>
                ))}

                {activeEval.cabinetConflicts.map((c, idx) => (
                  <div key={`${c.productId}-${idx}`} className={styles.guardBanner}>
                    <span>
                      <strong>Conflito com {c.productName}:</strong> {c.headline} — {c.detail}
                    </span>
                  </div>
                ))}

                {activeEval.aiInsight ? (
                  <div className={`${styles.guardBanner} ${styles.guardBannerOk}`}>
                    <Sparkles size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      <strong>Parecer Gemini IA:</strong> {activeEval.aiInsight}
                    </span>
                  </div>
                ) : null}

                {activeEval.aiErrorNote ? (
                  <p className={styles.statusNote}>{activeEval.aiErrorNote}</p>
                ) : null}
              </div>
            ) : (
              <p className={styles.statusNote}>
                Informe o nome ou selecione os ativos para receber a análise instantânea contra sua bancada, pele ({profile.skinType}) e histórico de incompatíveis.
              </p>
            )}

            <div className={styles.formGrid2}>
              <Button
                variant="secondary"
                disabled={!name.trim() || aiLoading}
                onClick={() => void handleAskGemini()}
              >
                <Bot size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>{aiLoading ? 'Consultando...' : 'Consultar Gemini IA'}</span>
              </Button>
              <Button
                variant="primary"
                disabled={!name.trim() || adding}
                onClick={() => void handleAddToBench()}
              >
                <Plus size={15} strokeWidth={2} aria-hidden="true" />
                <span>{adding ? 'Salvando...' : 'Adicionar à Bancada'}</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className={styles.stack}>
            {missingGaps.length === 0 ? (
              <div className={`${styles.guardBanner} ${styles.guardBannerOk}`}>
                <Radar size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Sua bancada cobre os pilares essenciais (Fotoproteção, Barreira, Antioxidante e Renovação) para pele {profile.skinType}.
                </span>
              </div>
            ) : (
              missingGaps.map((gap) => (
                <div key={gap.activeId} className={styles.heroCard}>
                  <div className={styles.rowBetween}>
                    <span
                      className={
                        gap.priority === 'essential' ? styles.badgeAlert : styles.badgeWarn
                      }
                    >
                      {gap.priority === 'essential' ? 'Lacuna Essencial' : 'Recomendado'}
                    </span>
                    <span className={styles.badgeNeutral}>{gap.guardian}</span>
                  </div>
                  <strong className={styles.stepTitle}>{gap.activeName}</strong>
                  <p className={styles.statusNote}>{gap.reason}</p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setName(`Novo ${gap.activeName}`);
                      setActives([gap.activeId]);
                      setAiEval(null);
                      setTab('evaluator');
                    }}
                  >
                    Avaliar candidato com {gap.activeName}
                  </Button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
