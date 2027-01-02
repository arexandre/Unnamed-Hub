'use client';

import React, { useState } from 'react';
import { Pencil, Pill, Plus, Trash2, X } from 'lucide-react';
import {
  SKIN_TYPE_LABELS,
  type AvencaMedication,
  type AvencaProfileState,
  type CyclePhase,
  type HormonalProfile,
  type HotShowerSensitivity,
  type SkinType,
} from '@/core/avenca/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { GuideTopicIllustration } from './GuideTopicIllustration';
import styles from '../Avenca.module.scss';

const SUSPECTED_CONDITIONS = [
  { key: 'rosacea', label: 'Tendência à Rosácea' },
  { key: 'foliculite', label: 'Foliculite / Pelo encravado' },
  { key: 'melasma', label: 'Melasma / Manchas' },
  { key: 'dermatite_atopica', label: 'Barreira atópica / seca' },
  { key: 'acne_adulta', label: 'Acne adulta' },
];

const SHOWER_LABELS: Record<HotShowerSensitivity, string> = {
  baixa: 'Baixa',
  moderada: 'Moderada',
  alta: 'Alta',
  critica: 'Crítica',
};

const HORMONE_LABELS: Record<HormonalProfile, string> = {
  testosterone: 'Testosterona',
  estrogen: 'Estrogênio / Progesterona',
  transition: 'Em transição / Ajuste',
};

export interface BiologyTabProps {
  profile: AvencaProfileState;
  medications: AvencaMedication[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

export function BiologyTab({
  profile,
  medications,
  onRefresh,
  onNotify,
}: BiologyTabProps) {
  const [editing, setEditing] = useState(false);

  const [skinType, setSkinType] = useState<SkinType>(profile.skinType);
  const [bodySkinType, setBodySkinType] = useState(profile.bodySkinType || 'normal');
  const [skinToneLabel, setSkinToneLabel] = useState(profile.skinToneLabel || '');
  const [hotShower, setHotShower] = useState<HotShowerSensitivity>(profile.hotShowerSensitivity);
  const [menstruates, setMenstruates] = useState(profile.menstruates);
  const [hormonalProfile, setHormonalProfile] = useState<HormonalProfile>(profile.hormonalProfile);
  const [cyclePhase, setCyclePhase] = useState<CyclePhase>(profile.cyclePhase);
  const [suspected, setSuspected] = useState<string[]>(profile.suspectedConditions);
  const [saving, setSaving] = useState(false);

  // Medications modal
  const [medSheetOpen, setMedSheetOpen] = useState(false);
  const [medName, setMedName] = useState('');
  const [medCategory, setMedCategory] = useState('oral');
  const [medPhoto, setMedPhoto] = useState(false);
  const [medImpact, setMedImpact] = useState('');
  const [medBusy, setMedBusy] = useState(false);

  function openEditor() {
    setSkinType(profile.skinType);
    setBodySkinType(profile.bodySkinType || 'normal');
    setSkinToneLabel(profile.skinToneLabel || '');
    setHotShower(profile.hotShowerSensitivity);
    setMenstruates(profile.menstruates);
    setHormonalProfile(profile.hormonalProfile);
    setCyclePhase(profile.cyclePhase);
    setSuspected(profile.suspectedConditions);
    setEditing(true);
  }

  async function handleSaveBiology(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skinType,
          bodySkinType: bodySkinType.trim() || 'normal',
          skinToneLabel: skinToneLabel.trim(),
          hotShowerSensitivity: hotShower,
          menstruates,
          hormonalProfile,
          cyclePhase,
          suspectedConditions: suspected,
        }),
      });
      if (res.ok) {
        setEditing(false);
        onNotify('Perfil de pele atualizado.');
        await onRefresh();
      } else {
        onNotify('Erro ao salvar perfil.', 'alert');
      }
    } catch {
      onNotify('Sem conexão ao salvar.', 'alert');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddMedication(e: React.FormEvent) {
    e.preventDefault();
    if (!medName.trim() || medBusy) return;
    setMedBusy(true);
    try {
      const res = await fetch('/api/avenca/medications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: medName.trim(),
          category: medCategory,
          photosensitiveAlert: medPhoto,
          barrierImpact: medImpact.trim(),
        }),
      });
      if (res.ok) {
        setMedName('');
        setMedImpact('');
        setMedPhoto(false);
        setMedSheetOpen(false);
        onNotify('Item adicionado à Farmácia Interna.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao salvar medicação.', 'alert');
    } finally {
      setMedBusy(false);
    }
  }

  async function handleDeleteMedication(id: string) {
    try {
      const res = await fetch(`/api/avenca/medications/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        onNotify('Item removido da Farmácia Interna.');
        await onRefresh();
      }
    } catch {
      onNotify('Erro ao remover medicação.', 'alert');
    }
  }

  const suspectedLabels = profile.suspectedConditions
    .map((key) => SUSPECTED_CONDITIONS.find((c) => c.key === key)?.label ?? key)
    .filter(Boolean);

  return (
    <div className={styles.stack}>
      {/* Summary-first Skin Profile Card */}
      <Card compact>
        {!editing ? (
          <div className={styles.stack}>
            <div className={styles.rowBetween}>
              <div className={styles.stepCopy}>
                <strong className={styles.stepTitle}>Perfil de Pele</strong>
                <span className={styles.stepMeta}>
                  Resumo usado para personalizar alertas e recomendações.
                </span>
              </div>
              <Button size="sm" variant="secondary" onClick={openEditor}>
                <Pencil size={13} aria-hidden="true" />
                <span>Editar</span>
              </Button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: 'var(--space-2)',
              }}
            >
              <div className={styles.turnoRow} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                <span className={styles.kpiLabel}>Pele facial</span>
                <strong className={styles.stepTitle}>
                  {SKIN_TYPE_LABELS[profile.skinType] ?? profile.skinType}
                </strong>
              </div>
              <div className={styles.turnoRow} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                <span className={styles.kpiLabel}>Pele corporal</span>
                <strong className={styles.stepTitle} style={{ textTransform: 'capitalize' }}>
                  {profile.bodySkinType || 'Normal'}
                </strong>
              </div>
              <div className={styles.turnoRow} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                <span className={styles.kpiLabel}>Banho quente</span>
                <strong className={styles.stepTitle}>
                  {SHOWER_LABELS[profile.hotShowerSensitivity]}
                </strong>
              </div>
              <div className={styles.turnoRow} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                <span className={styles.kpiLabel}>Perfil hormonal</span>
                <strong className={styles.stepTitle}>
                  {HORMONE_LABELS[profile.hormonalProfile]}
                </strong>
              </div>
            </div>

            {profile.skinToneLabel ? (
              <p className={styles.stepMeta}>
                <strong>Tom / Fototipo:</strong> {profile.skinToneLabel}
              </p>
            ) : null}

            {suspectedLabels.length > 0 ? (
              <p className={styles.stepMeta}>
                <strong>Pontos de atenção:</strong> {suspectedLabels.join(' · ')}
              </p>
            ) : null}
          </div>
        ) : (
          <form onSubmit={(e) => void handleSaveBiology(e)} className={styles.stack}>
            <div className={styles.rowBetween}>
              <strong className={styles.stepTitle}>Editar Perfil de Pele</strong>
              <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(false)}>
                <X size={14} aria-hidden="true" />
                <span>Cancelar</span>
              </Button>
            </div>

            <div className={styles.formGrid2}>
              <Select
                id="bio-skin"
                label="Pele facial"
                value={skinType}
                onChange={(e) => setSkinType(e.target.value as SkinType)}
              >
                <option value="mista">Mista</option>
                <option value="oleosa">Oleosa</option>
                <option value="seca">Seca</option>
                <option value="sensivel">Sensível</option>
                <option value="normal">Normal</option>
              </Select>
              <Select
                id="bio-body"
                label="Pele corporal"
                value={bodySkinType}
                onChange={(e) => setBodySkinType(e.target.value)}
              >
                <option value="normal">Normal</option>
                <option value="seca">Seca</option>
                <option value="sensivel">Sensível</option>
                <option value="oleosa">Oleosa / Acnéica</option>
              </Select>
            </div>

            <div className={styles.formGrid2}>
              <Input
                id="bio-tone"
                label="Tom / Fototipo (opc.)"
                placeholder="Ex.: Oliva claro, Fototipo IV..."
                value={skinToneLabel}
                onChange={(e) => setSkinToneLabel(e.target.value)}
              />
              <Select
                id="bio-shower"
                label="Sensibilidade a banho quente"
                value={hotShower}
                onChange={(e) => setHotShower(e.target.value as HotShowerSensitivity)}
              >
                <option value="baixa">Baixa</option>
                <option value="moderada">Moderada</option>
                <option value="alta">Alta (desidrata rápido)</option>
                <option value="critica">Crítica (dispara vermelhidão)</option>
              </Select>
            </div>

            <Select
              id="bio-hormone"
              label="Perfil hormonal predominante"
              value={hormonalProfile}
              onChange={(e) => setHormonalProfile(e.target.value as HormonalProfile)}
            >
              <option value="testosterone">Testosterona</option>
              <option value="estrogen">Estrogênio / Progesterona</option>
              <option value="transition">Em transição / Ajuste</option>
            </Select>

            <Toggle
              checked={menstruates}
              onChange={setMenstruates}
              label="Acompanhar ciclo menstrual"
              description="Quando desativado, oculta formulários e alertas de ciclo menstrual."
            />

            {menstruates ? (
              <Select
                id="bio-cycle"
                label="Fase atual do ciclo"
                value={cyclePhase}
                onChange={(e) => setCyclePhase(e.target.value as CyclePhase)}
              >
                <option value="folicular">Folicular</option>
                <option value="ovulatoria">Ovulatória</option>
                <option value="lutea">Lútea (pré-menstrual)</option>
                <option value="menstrual">Menstrual</option>
              </Select>
            ) : null}

            <div>
              <span className={styles.fieldLabel}>Pontos de atenção</span>
              <div className={styles.chipStrip}>
                {SUSPECTED_CONDITIONS.map((cond) => {
                  const active = suspected.includes(cond.key);
                  return (
                    <button
                      key={cond.key}
                      type="button"
                      className={`${styles.chip} ${active ? styles.chipActive : ''}`}
                      onClick={() =>
                        setSuspected((prev) =>
                          prev.includes(cond.key)
                            ? prev.filter((x) => x !== cond.key)
                            : [...prev, cond.key]
                        )
                      }
                    >
                      {cond.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <Button type="submit" variant="primary" fullWidth disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar perfil'}
            </Button>
          </form>
        )}
      </Card>

      {/* Farmácia Interna */}
      <Card compact>
        <div className={styles.stack}>
          <div className={styles.rowBetween}>
            <div className={styles.stepCopy}>
              <strong className={styles.stepTitle}>
                <Pill size={14} style={{ display: 'inline', marginRight: 6 }} />
                Farmácia Interna
              </strong>
              <span className={styles.stepMeta}>
                Medicamentos e suplementos ativos ({medications.length}).
              </span>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setMedSheetOpen(true)}>
              <Plus size={14} />
              <span>Adicionar</span>
            </Button>
          </div>

          {medications.length === 0 ? (
            <p className={styles.statusNote}>
              Nenhum medicamento ativo registrado.
            </p>
          ) : (
            <div className={styles.stepList}>
              {medications.map((med) => (
                <div key={med.id} className={styles.turnoRow}>
                  <div className={styles.stepCopy}>
                    <span className={styles.stepTitle}>{med.name}</span>
                    <span className={styles.stepMeta}>
                      {med.category}
                      {med.photosensitiveAlert ? ' · Sensibiliza ao sol' : ''}
                    </span>
                    {med.barrierImpact ? (
                      <span className={styles.stepNote}>{med.barrierImpact}</span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => void handleDeleteMedication(med.id)}
                    aria-label={`Remover ${med.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* Guia Rápido recolhido */}
      <Card compact>
        <div className={styles.stack}>
          <strong className={styles.stepTitle}>Guia rápido da pele</strong>

          <details className={styles.wisdomDetails}>
            <summary>Rosácea &amp; vermelhidão com calor</summary>
            <div className={styles.wisdomBody}>
              <GuideTopicIllustration kind="rosacea" />
              <p style={{ marginTop: 6 }}>
                Banho quente e ácidos fortes dilatam capilares. Priorize Centella Asiática, Niacinamida e Ácido Azelaico.
              </p>
            </div>
          </details>

          <details className={styles.wisdomDetails}>
            <summary>Purging vs. irritação</summary>
            <div className={styles.wisdomBody}>
              <GuideTopicIllustration kind="purging_vs_barrier" />
              <p style={{ marginTop: 6 }}>
                Purging surge nas áreas com cravos e cede em 3–4 semanas. Ardência difusa e descamação pedem pausa de ácidos.
              </p>
            </div>
          </details>

          <details className={styles.wisdomDetails}>
            <summary>Ressecamento em clima seco</summary>
            <div className={styles.wisdomBody}>
              <GuideTopicIllustration kind="seasonal_dryness" />
              <p style={{ marginTop: 6 }}>
                Em ar seco ou frio, sele hidratantes aquosos com um creme rico em Ceramidas por cima.
              </p>
            </div>
          </details>
        </div>
      </Card>

      <Sheet
        open={medSheetOpen}
        onClose={() => setMedSheetOpen(false)}
        title="Adicionar à Farmácia Interna"
      >
        <form onSubmit={(e) => void handleAddMedication(e)} className={styles.stack}>
          <Input
            id="med-name"
            label="Nome do medicamento / suplemento"
            placeholder="Ex.: Doxiciclina, Isotretinoína, Biotina"
            value={medName}
            onChange={(e) => setMedName(e.target.value)}
            required
          />
          <Select
            id="med-cat"
            label="Categoria"
            value={medCategory}
            onChange={(e) => setMedCategory(e.target.value)}
          >
            <option value="oral">Uso oral</option>
            <option value="topico">Prescrição tópica</option>
            <option value="suplemento">Suplemento</option>
          </Select>
          <Toggle
            checked={medPhoto}
            onChange={setMedPhoto}
            label="Aumenta sensibilidade ao sol"
            description="Avisa no Consultor de Compra para ter cautela com ácidos e retinoides."
          />
          <Input
            id="med-impact"
            label="Efeito na pele (opc.)"
            placeholder="Ex.: Resseca lábios e bochechas"
            value={medImpact}
            onChange={(e) => setMedImpact(e.target.value)}
          />
          <Button type="submit" variant="primary" fullWidth disabled={medBusy}>
            {medBusy ? 'Salvando...' : 'Salvar medicação'}
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
