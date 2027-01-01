'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useAppearance } from '@/core/AppearanceProvider';
import { useSession } from '@/core/SessionProvider';
import {
  BODY_FONT_OPTIONS,
  DISPLAY_FONT_OPTIONS,
  formatDynamicGreeting,
  sanitizeGoogleFontName,
} from '@/core/appearance/googleFonts';
import {
  BRAND_ICON_OPTIONS,
  DEFAULT_APPEARANCE,
  PALETTE_PRESETS,
  resolveEffectivePaletteTokens,
  type BrandIconKey,
  type CustomColorsInput,
  type PalettePresetKey,
  type UserAppearance,
} from '@/core/appearance/presets';
import { PageHeader } from '@/components/shell/PageHeader';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './SettingsAparencia.module.scss';

const CUSTOM_COLOR_FIELDS: { key: keyof CustomColorsInput; label: string }[] = [
  { key: 'bgCanvas', label: 'Fundo principal' },
  { key: 'bgSurface', label: 'Superfície de cards' },
  { key: 'bgSubtle', label: 'Fundo suave' },
  { key: 'brandPrimary', label: 'Cor primária' },
  { key: 'accentGreen', label: 'Verde de progresso' },
  { key: 'accentRed', label: 'Vermelho editorial' },
];

export function SettingsAparenciaView() {
  const { authUser } = useSession();
  const {
    appearance,
    previewAppearance,
    clearPreview,
    saveAppearance,
    resetToDefaults,
  } = useAppearance();

  const [draft, setDraft] = useState<UserAppearance>(appearance);
  const [customDisplayFont, setCustomDisplayFont] = useState('');
  const [customBodyFont, setCustomBodyFont] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'alert'>('ok');

  useEffect(() => {
    setDraft(appearance);
    setCustomDisplayFont(
      DISPLAY_FONT_OPTIONS.includes(appearance.displayFont) ? '' : appearance.displayFont
    );
    setCustomBodyFont(
      BODY_FONT_OPTIONS.includes(appearance.bodyFont) ? '' : appearance.bodyFont
    );
  }, [appearance]);

  useEffect(() => {
    return () => {
      clearPreview();
    };
  }, [clearPreview]);

  function updateDraft(patch: Partial<UserAppearance>) {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      previewAppearance(next);
      return next;
    });
  }

  function updateCustomColor(key: keyof CustomColorsInput, value: string) {
    setDraft((prev) => {
      const next: UserAppearance = {
        ...prev,
        palettePreset: 'custom',
        customColors: {
          ...prev.customColors,
          [key]: value.toUpperCase(),
        },
      };
      previewAppearance(next);
      return next;
    });
  }

  const resolvedTokens = useMemo(() => resolveEffectivePaletteTokens(draft), [draft]);
  const liveGreeting =
    formatDynamicGreeting({
      displayName: authUser?.displayName ?? 'Você',
      greetingName: draft.greetingName,
      greetingEnabled: draft.greetingEnabled,
    }) ?? 'Hub';

  const firstNamePlaceholder = (authUser?.displayName ?? 'Seu nome').trim().split(/\s+/)[0];
  const monogramChar = (draft.greetingName || authUser?.displayName || 'H').charAt(0);

  async function handleSave() {
    setSaving(true);
    setFeedback('');
    const result = await saveAppearance(draft);
    setSaving(false);
    if (result.ok) {
      setFeedbackTone('ok');
      setFeedback('Aparência salva na sua conta.');
    } else {
      setFeedbackTone('alert');
      setFeedback(result.error ?? 'Erro ao salvar aparência.');
    }
  }

  async function handleReset() {
    setSaving(true);
    setFeedback('');
    const result = await resetToDefaults();
    setSaving(false);
    if (result.ok) {
      setDraft(DEFAULT_APPEARANCE);
      setCustomDisplayFont('');
      setCustomBodyFont('');
      setFeedbackTone('ok');
      setFeedback('Padrão Editorial restaurado.');
    } else {
      setFeedbackTone('alert');
      setFeedback(result.error ?? 'Erro ao restaurar.');
    }
  }

  return (
    <>
      <PageHeader
        title="Aparência"
        subtitle="Saudação, ícone, cores e fontes online"
        backHref="/ajustes"
      />
      <div className={styles.page}>
        {feedback ? (
          <p className={`${styles.feedback} ${feedbackTone === 'alert' ? styles.toneAlert : styles.toneOk}`}>
            {feedback}
          </p>
        ) : null}

        <div className={styles.previewCard} aria-label="Prévia ao vivo">
          <div className={styles.previewTop}>
            <div className={styles.previewBrand}>
              <span className={styles.previewMark}>
                <BrandMark icon={draft.brandIcon} monogramChar={monogramChar} size={22} />
              </span>
              <div>
                <p className={styles.previewTitle}>{liveGreeting}</p>
                <p className={styles.previewSub}>
                  Display: {draft.displayFont} · Interface: {draft.bodyFont}
                </p>
              </div>
            </div>
          </div>
          <div className={styles.previewPills}>
            <span className={styles.pillPrimary}>Primária</span>
            <span className={styles.pillGreen}>Piso batido</span>
            <span className={styles.pillRed}>Ofensiva</span>
          </div>
        </div>

        <SectionHeader title="Saudação dinâmica na Home" />
        <Card compact>
          <div className={styles.stack}>
            <Toggle
              checked={draft.greetingEnabled}
              onChange={(v) => updateDraft({ greetingEnabled: v })}
              label="Exibir saudação por horário"
              description="Alterna entre Bom dia (05h–11h), Boa tarde (12h–17h) e Boa noite (18h–04h)."
            />
            <Input
              id="appearance-greeting-name"
              label="Apelido ou nome (opcional)"
              placeholder={firstNamePlaceholder}
              value={draft.greetingName}
              onChange={(e) => updateDraft({ greetingName: e.target.value.slice(0, 40) })}
              disabled={!draft.greetingEnabled}
            />
          </div>
        </Card>

        <SectionHeader title="Ícone do Hub" />
        <div className={styles.iconGrid}>
          {BRAND_ICON_OPTIONS.map((item) => {
            const active = draft.brandIcon === item.key;
            return (
              <button
                key={item.key}
                type="button"
                className={`${styles.iconTile} ${active ? styles.iconTileActive : ''}`}
                onClick={() => updateDraft({ brandIcon: item.key as BrandIconKey })}
                aria-pressed={active}
              >
                <BrandMark icon={item.key} monogramChar={monogramChar} size={24} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <SectionHeader title="Paleta de cores" />
        <div className={styles.paletteGrid}>
          {PALETTE_PRESETS.map((preset) => {
            const active = draft.palettePreset === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                className={`${styles.paletteTile} ${active ? styles.paletteTileActive : ''}`}
                onClick={() =>
                  updateDraft({ palettePreset: preset.key as PalettePresetKey })
                }
                aria-pressed={active}
              >
                <span className={styles.paletteCopy}>
                  <span className={styles.paletteTitle}>{preset.label}</span>
                  <span className={styles.paletteDesc}>{preset.description}</span>
                </span>
                <span className={styles.swatches} aria-hidden="true">
                  <span className={styles.swatch} style={{ backgroundColor: preset.tokens.bgCanvas }} />
                  <span className={styles.swatch} style={{ backgroundColor: preset.tokens.brandPrimary }} />
                  <span className={styles.swatch} style={{ backgroundColor: preset.tokens.accentGreen }} />
                  <span className={styles.swatch} style={{ backgroundColor: preset.tokens.accentRed }} />
                </span>
              </button>
            );
          })}

          <button
            type="button"
            className={`${styles.paletteTile} ${
              draft.palettePreset === 'custom' ? styles.paletteTileActive : ''
            }`}
            onClick={() =>
              updateDraft({
                palettePreset: 'custom',
                customColors: {
                  bgCanvas: draft.customColors.bgCanvas ?? resolvedTokens.bgCanvas,
                  bgSurface: draft.customColors.bgSurface ?? resolvedTokens.bgSurface,
                  bgSubtle: draft.customColors.bgSubtle ?? resolvedTokens.bgSubtle,
                  brandPrimary: draft.customColors.brandPrimary ?? resolvedTokens.brandPrimary,
                  accentGreen: draft.customColors.accentGreen ?? resolvedTokens.accentGreen,
                  accentRed: draft.customColors.accentRed ?? resolvedTokens.accentRed,
                },
              })
            }
            aria-pressed={draft.palettePreset === 'custom'}
          >
            <span className={styles.paletteCopy}>
              <span className={styles.paletteTitle}>Personalizado</span>
              <span className={styles.paletteDesc}>Escolha cada cor manualmente em hex</span>
            </span>
          </button>
        </div>

        {draft.palettePreset === 'custom' ? (
          <Card compact>
            <div className={styles.stack}>
              <div className={styles.customGrid}>
                {CUSTOM_COLOR_FIELDS.map((field) => {
                  const val =
                    draft.customColors[field.key] ??
                    (resolvedTokens[field.key as keyof typeof resolvedTokens] as string) ??
                    '#FAF2E3';
                  return (
                    <div key={field.key} className={styles.colorField}>
                      <label htmlFor={`color-${field.key}`} className={styles.colorLabel}>
                        {field.label}
                      </label>
                      <div className={styles.colorInputRow}>
                        <input
                          id={`color-${field.key}`}
                          type="color"
                          className={styles.colorPicker}
                          value={/^#[0-9a-fA-F]{6}$/.test(val) ? val : '#1248C8'}
                          onChange={(e) => updateCustomColor(field.key, e.target.value)}
                        />
                        <input
                          type="text"
                          className={styles.colorHex}
                          value={val}
                          maxLength={7}
                          onChange={(e) => updateCustomColor(field.key, e.target.value)}
                          aria-label={`${field.label} em hexadecimal`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <Button size="sm" variant="ghost" onClick={() => void handleReset()}>
                Restaurar padrão
              </Button>
            </div>
          </Card>
        ) : null}

        <SectionHeader title="Fonte Display (títulos curtos)" />
        <Card compact>
          <div className={styles.stack}>
            <div className={styles.chipRow}>
              {DISPLAY_FONT_OPTIONS.map((font) => {
                const active = draft.displayFont === font;
                return (
                  <button
                    key={font}
                    type="button"
                    className={`${styles.chip} ${active ? styles.chipActive : ''}`}
                    onClick={() => {
                      setCustomDisplayFont('');
                      updateDraft({ displayFont: font });
                    }}
                  >
                    {font}
                  </button>
                );
              })}
            </div>
            <Input
              id="appearance-display-custom"
              label="Outra fonte do Google Fonts"
              placeholder="Ex.: Playfair Display, Rubik Bubbles"
              value={customDisplayFont}
              onChange={(e) => {
                const raw = e.target.value;
                setCustomDisplayFont(raw);
                if (raw.trim().length > 2) {
                  updateDraft({ displayFont: sanitizeGoogleFontName(raw) });
                }
              }}
            />
          </div>
        </Card>

        <SectionHeader title="Fonte de Interface (textos e listas)" />
        <Card compact>
          <div className={styles.stack}>
            <div className={styles.chipRow}>
              {BODY_FONT_OPTIONS.map((font) => {
                const active = draft.bodyFont === font;
                return (
                  <button
                    key={font}
                    type="button"
                    className={`${styles.chip} ${active ? styles.chipActive : ''}`}
                    onClick={() => {
                      setCustomBodyFont('');
                      updateDraft({ bodyFont: font });
                    }}
                  >
                    {font}
                  </button>
                );
              })}
            </div>
            <Input
              id="appearance-body-custom"
              label="Outra fonte do Google Fonts"
              placeholder="Ex.: Manrope, Work Sans"
              value={customBodyFont}
              onChange={(e) => {
                const raw = e.target.value;
                setCustomBodyFont(raw);
                if (raw.trim().length > 2) {
                  updateDraft({ bodyFont: sanitizeGoogleFontName(raw) });
                }
              }}
            />
          </div>
        </Card>

        <div className={styles.actionsRow}>
          <Button variant="primary" fullWidth onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Salvando...' : 'Salvar aparência'}
          </Button>
          <Button variant="ghost" fullWidth onClick={() => void handleReset()} disabled={saving}>
            Restaurar padrão
          </Button>
        </div>
      </div>
    </>
  );
}
