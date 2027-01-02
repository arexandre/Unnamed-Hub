'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  HOME_QUICK_SHORTCUTS_SETTING_KEY,
  parseAndSanitizeQuickShortcuts,
} from '@/core/home/quickShortcuts';
import {
  HUB_MODULE_MAP,
  isRegisteredModuleKey,
  type HubModuleKey,
} from '@/core/modules/registry';
import type { RuleModuleKey } from '@/core/rules/moduleRules';
import { useSession } from '@/core/SessionProvider';
import { ModuleBrandLogo } from '@/components/shell/moduleIcons';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { AvencaSettingsPanel } from '@/components/avenca/AvencaSettingsPanel';
import { InaraSettingsPanel } from '@/components/inara/InaraSettingsPanel';
import { ModuleRulesEditor } from './ModuleRulesEditor';
import { SettingsCalendarioView } from './SettingsCalendarioView';
import styles from './SettingsModulos.module.scss';

const RULE_MODULE_KEYS = new Set<string>([
  'academia',
  'avenca',
  'companero',
  'leitura',
  'inara',
]);

const INTERNAL_CONFIG_LINKS: Partial<
  Record<HubModuleKey, { href: string; label: string }[]>
> = {
  academia: [{ href: '/academia', label: 'Abrir Academia' }],
  avenca: [
    { href: '/avenca/perfil', label: 'Perfil e rotina da Avenca' },
    { href: '/avenca', label: 'Abrir Avenca' },
  ],
  companero: [{ href: '/companero', label: 'Abrir Compañero' }],
  leitura: [{ href: '/leitura', label: 'Abrir Estante de Leitura' }],
  inara: [
    { href: '/inara/ajustes', label: 'Abrir Ajustes na Inara' },
    { href: '/inara/tarefas', label: 'Ver tarefas da casa' },
  ],
  financas: [{ href: '/financas', label: 'Abrir Finanças' }],
  metas: [{ href: '/metas', label: 'Gerenciar Metas' }],
  layers: [{ href: '/layers', label: 'Abrir prévia de Layers' }],
};

export function ModuleSettingsDetailView({ moduleKey }: { moduleKey: string }) {
  const { authUser, authLoaded, isModuleAllowed, settingsValues, timeWindows } = useSession();

  const validKey = isRegisteredModuleKey(moduleKey) ? moduleKey : null;
  const mod = validKey ? HUB_MODULE_MAP[validKey] : null;
  const allowed =
    validKey !== null &&
    isModuleAllowed(validKey) &&
    (!mod?.requiresHousehold || !authUser || authUser.inHousehold);

  const matchingWindows = useMemo(() => {
    if (!validKey) return [];
    return timeWindows.filter((w) => w.moduleIds.includes(validKey as never));
  }, [timeWindows, validKey]);

  const matchingShortcuts = useMemo(() => {
    if (!validKey) return [];
    return parseAndSanitizeQuickShortcuts(
      settingsValues[HOME_QUICK_SHORTCUTS_SETTING_KEY]
    ).filter((sc) => sc.moduleKey === validKey);
  }, [settingsValues, validKey]);

  if (!validKey || !mod || (authLoaded && !allowed)) {
    return (
      <>
        <PageHeader title="Módulo indisponível" backHref="/ajustes/modulos" />
        <div className={styles.page}>
          <EmptyState
            title="Configuração não encontrada"
            description="Este módulo não existe ou não está liberado para sua conta."
          />
          <Link href="/ajustes/modulos">
            <Button size="sm" variant="secondary">
              Voltar para Módulos
            </Button>
          </Link>
        </div>
      </>
    );
  }

  const extraLinks = INTERNAL_CONFIG_LINKS[validKey] ?? [];
  const hasRuleEditor = RULE_MODULE_KEYS.has(validKey);

  return (
    <>
      <PageHeader
        title={`Ajustes · ${mod.label}`}
        subtitle={mod.shortDescription}
        backHref="/ajustes/modulos"
      />

      <div className={styles.page} data-module-accent={mod.accentToken}>
        <Card compact>
          <div className={styles.modCardLeft}>
            <span className={styles.logoBox} aria-hidden="true">
              <ModuleBrandLogo logoKey={mod.logoIconKey} size={22} />
            </span>
            <div className={styles.copy}>
              <span className={styles.title}>{mod.label}</span>
              <span className={styles.desc}>{mod.shortDescription}</span>
            </div>
          </div>
          {extraLinks.length > 0 ? (
            <div className={styles.linksRow} style={{ marginTop: 12 }}>
              {extraLinks.map((lnk) => (
                <Link key={lnk.href} href={lnk.href}>
                  <Button size="sm" variant="secondary">
                    {lnk.label}
                  </Button>
                </Link>
              ))}
            </div>
          ) : null}
        </Card>

        {validKey === 'calendario' ? (
          <SettingsCalendarioView embedded />
        ) : validKey === 'avenca' ? (
          <AvencaSettingsPanel embedded />
        ) : validKey === 'inara' ? (
          <InaraSettingsPanel embedded />
        ) : hasRuleEditor ? (
          <ModuleRulesEditor moduleKey={validKey as RuleModuleKey} embedded />
        ) : validKey === 'layers' ? (
          <Card compact>
            <div className={styles.copy}>
              <span className={styles.title}>Em breve</span>
              <span className={styles.desc}>
                As preferências de trilhas, aulas e player serão liberadas assim que o espaço
                Layers estiver disponível.
              </span>
            </div>
          </Card>
        ) : (
          <Card compact>
            <div className={styles.copy}>
              <span className={styles.title}>
                {validKey === 'financas' ? 'Preferências de Finanças' : 'Preferências de Metas'}
              </span>
              <span className={styles.desc}>
                {validKey === 'financas'
                  ? 'Gerencie contas recorrentes, divisões da casa e categorias diretamente no módulo Finanças.'
                  : 'Crie prazos, acompanhe progresso e conecte suas metas ao calendário diretamente no módulo Metas.'}
              </span>
            </div>
          </Card>
        )}

        {validKey !== 'calendario' ? (
          <>
            <SectionHeader
              title="Faixas de horário associadas"
              action={
                <Link href="/ajustes/janelas" className={styles.inlineLink}>
                  Editar horários
                </Link>
              }
            />
            <Card compact>
              {matchingWindows.length === 0 ? (
                <p className={styles.desc}>
                  Nenhuma faixa de horário inclui {mod.label} atualmente.
                </p>
              ) : (
                <div className={styles.metaList}>
                  {matchingWindows.map((w) => (
                    <div key={w.id} className={styles.metaRow}>
                      <span className={styles.metaStrong}>{w.name}</span>
                      <span>
                        {w.startHhmm}–{w.endHhmm} · {w.isActive ? 'Ativa' : 'Pausada'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <SectionHeader
              title="Atalhos na Home"
              action={
                <Link href="/" className={styles.inlineLink}>
                  Personalizar na Home
                </Link>
              }
            />
            <Card compact>
              {matchingShortcuts.length === 0 ? (
                <p className={styles.desc}>
                  Nenhum botão rápido de {mod.label} no Acesso rápido da sua Home.
                </p>
              ) : (
                <div className={styles.metaList}>
                  {matchingShortcuts.map((sc) => (
                    <div key={sc.id} className={styles.metaRow}>
                      <span className={styles.metaStrong}>{sc.title}</span>
                      <span>
                        {sc.kind === 'custom_habit'
                          ? `Atalho livre · +${sc.points ?? 1} pt`
                          : 'Ação rápida'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        ) : null}
      </div>
    </>
  );
}
