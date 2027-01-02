'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, MapPin, Moon, Sun, User } from 'lucide-react';
import type { AvencaProfileState, AvencaSolarInfo } from '@/core/avenca/types';
import { useSession } from '@/core/SessionProvider';
import { ModuleRulesEditor } from '@/components/settings/ModuleRulesEditor';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './Avenca.module.scss';

export interface AvencaSettingsPanelProps {
  embedded?: boolean;
  profile?: AvencaProfileState | null;
  solar?: AvencaSolarInfo | null;
  onProfileUpdated?: () => Promise<void> | void;
  onNotify?: (msg: string, tone?: 'ok' | 'alert') => void;
}

export function AvencaSettingsPanel({
  embedded = false,
  profile: externalProfile,
  solar: externalSolar,
  onProfileUpdated,
  onNotify,
}: AvencaSettingsPanelProps) {
  const { settingsValues, saveUserSetting } = useSession();

  const [loadedProfile, setLoadedProfile] = useState<AvencaProfileState | null>(
    externalProfile ?? null
  );
  const [loadedSolar, setLoadedSolar] = useState<AvencaSolarInfo | null>(
    externalSolar ?? null
  );
  const [loadingProfile, setLoadingProfile] = useState(!externalProfile);

  const [city, setCity] = useState(externalProfile?.city ?? '');
  const [savingCity, setSavingCity] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<{ text: string; tone: 'ok' | 'alert' } | null>(
    null
  );

  const notify = useCallback(
    (text: string, tone: 'ok' | 'alert' = 'ok') => {
      if (onNotify) {
        onNotify(text, tone);
      } else {
        setLocalFeedback({ text, tone });
      }
    },
    [onNotify]
  );

  const activeProfile = externalProfile ?? loadedProfile;
  const activeSolar = externalSolar ?? loadedSolar;

  const fetchAvencaSummary = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const res = await fetch('/api/avenca', { cache: 'no-store' });
      const json = (await res.json()) as {
        ok?: boolean;
        profile?: AvencaProfileState;
        solar?: AvencaSolarInfo;
      };
      if (res.ok && json.ok) {
        if (json.profile) {
          setLoadedProfile(json.profile);
          setCity(json.profile.city ?? '');
        }
        if (json.solar) setLoadedSolar(json.solar);
      }
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    if (externalProfile) {
      setCity(externalProfile.city ?? '');
      setLoadingProfile(false);
      return;
    }
    void fetchAvencaSummary();
  }, [externalProfile, fetchAvencaSummary]);

  const labAlertsEnabled = settingsValues['avenca.lab_alerts_enabled'] !== false;
  const paoAlertsEnabled = settingsValues['avenca.pao_alerts_enabled'] !== false;

  async function handleSaveCity(e: React.FormEvent) {
    e.preventDefault();
    if (savingCity) return;
    setSavingCity(true);
    try {
      const trimmedCity = city.trim();
      const res = await fetch('/api/avenca/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city: trimmedCity }),
      });
      if (!res.ok) {
        notify('Não foi possível salvar a cidade de referência.', 'alert');
        return;
      }
      if (onProfileUpdated) {
        await onProfileUpdated();
      } else {
        await fetchAvencaSummary();
      }
      notify('Cidade atualizada. O ciclo solar (Araci e Jaci) foi recalculado.');
    } catch {
      notify('Sem conexão ao salvar a cidade.', 'alert');
    } finally {
      setSavingCity(false);
    }
  }

  async function handleToggleSetting(key: string, nextValue: boolean, label: string) {
    try {
      await saveUserSetting(key, nextValue);
      notify(`${label}: ${nextValue ? 'ativado' : 'pausado'}.`);
    } catch {
      notify('Erro ao salvar preferência.', 'alert');
    }
  }

  return (
    <div className={styles.stack}>
      {!embedded ? (
        <div className={styles.rowBetween}>
          <div className={styles.stepCopy}>
            <strong className={styles.stepTitle}>Ajustes da Avenca</strong>
            <span className={styles.stepMeta}>
              Cidade solar, regras de rotina e alertas sincronizados com Configurações → Módulos.
            </span>
          </div>
          <Link href="/ajustes/modulos/avenca">
            <Button size="sm" variant="ghost">
              Ver em Configurações
            </Button>
          </Link>
        </div>
      ) : null}

      {localFeedback ? (
        <div
          className={`${styles.guardBanner} ${
            localFeedback.tone === 'alert' ? styles.guardBannerAlert : styles.guardBannerOk
          }`}
        >
          <span>{localFeedback.text}</span>
        </div>
      ) : null}

      {/* 1. Cidade & Ciclo Solar */}
      <SectionHeader title="Cidade & Ciclo Solar (Araci / Jaci)" />
      <Card compact>
        <form onSubmit={(e) => void handleSaveCity(e)} className={styles.stack}>
          <div className={styles.rowGap2}>
            <MapPin size={16} strokeWidth={1.75} aria-hidden="true" />
            <span className={styles.stepMeta}>
              Usamos o nascer e o pôr do sol da sua cidade para alternar automaticamente entre Araci (dia) e Jaci (noite).
            </span>
          </div>

          {activeSolar ? (
            <div className={styles.guardBanner}>
              {activeSolar.isDaytime ? (
                <Sun size={15} strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Moon size={15} strokeWidth={1.8} aria-hidden="true" />
              )}
              <span>
                <strong>{activeSolar.guardian} ativa agora</strong> · Nascer do sol às{' '}
                {activeSolar.sunriseHhmm} · Pôr do sol às {activeSolar.sunsetHhmm}
                {activeSolar.source === 'fallback' ? ' (horário padrão)' : ''}
              </span>
            </div>
          ) : null}

          <Input
            id="avenca-settings-city"
            label="Cidade de referência"
            placeholder={loadingProfile ? 'Carregando...' : 'Ex.: São Paulo, Florianópolis, Salvador'}
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />

          <div className={styles.rowBetween}>
            <span className={styles.stepMeta}>
              {activeProfile?.city
                ? `Atual: ${activeProfile.city}`
                : 'Sem cidade definida (usando 06:00–18:00 BRT)'}
            </span>
            <Button type="submit" size="sm" variant="primary" disabled={savingCity}>
              {savingCity ? 'Salvando...' : 'Salvar cidade'}
            </Button>
          </div>
        </form>
      </Card>

      {/* 2. Alertas & Perfil de Pele */}
      <SectionHeader title="Alertas & Perfil de Pele" />
      <Card compact>
        <div className={styles.stack}>
          <div className={styles.rowGap2}>
            <Bell size={15} strokeWidth={1.75} aria-hidden="true" />
            <span className={styles.stepTitle}>Avisos da Avenca</span>
          </div>
          <Toggle
            checked={labAlertsEnabled}
            onChange={(v) =>
              void handleToggleSetting(
                'avenca.lab_alerts_enabled',
                v,
                'Alertas de cuidado e avaliações'
              )
            }
            label="Alertas de cuidado, eventos e avaliações"
            description="Exibe lembretes no sino quando houver modo cuidado ativo, evento próximo ou revisão pendente."
          />
          <Toggle
            checked={paoAlertsEnabled}
            onChange={(v) =>
              void handleToggleSetting(
                'avenca.pao_alerts_enabled',
                v,
                'Alertas de validade após aberto'
              )
            }
            label="Alertas de validade após aberto e oxidação"
            description="Avisa quando um produto se aproxima do prazo após aberto ou tem risco de oxidação (ex.: Vitamina C)."
          />
          <div className={styles.rowBetween}>
            <span className={styles.stepMeta}>
              Tipo de pele, banho quente, medicações e anamnese ficam no seu perfil.
            </span>
            <Link href="/avenca/perfil">
              <Button size="sm" variant="secondary">
                <User size={14} aria-hidden="true" />
                <span>Abrir Perfil de Pele</span>
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* 3. Regras de Rotina & Ofensiva */}
      <SectionHeader title="Regras de Rotina & Ofensiva" />
      <ModuleRulesEditor moduleKey="avenca" embedded />
    </div>
  );
}
