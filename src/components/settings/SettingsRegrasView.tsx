'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { RuleModuleKey } from '@/core/rules/moduleRules';
import { PageHeader } from '@/components/shell/PageHeader';
import { ModuleRulesEditor } from './ModuleRulesEditor';
import styles from './SettingsRegras.module.scss';

const MODULE_TABS: { key: RuleModuleKey; label: string }[] = [
  { key: 'academia', label: 'Academia' },
  { key: 'avenca', label: 'Avenca' },
  { key: 'companero', label: 'Compañero' },
  { key: 'leitura', label: 'Leitura' },
  { key: 'inara', label: 'Inara' },
];

function isRuleTab(val: string | null): val is RuleModuleKey {
  return (
    val === 'academia' ||
    val === 'avenca' ||
    val === 'companero' ||
    val === 'leitura' ||
    val === 'inara'
  );
}

export function SettingsRegrasView() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<RuleModuleKey>(isRuleTab(initialTab) ? initialTab : 'academia');

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (isRuleTab(paramTab)) setTab(paramTab);
  }, [searchParams]);

  return (
    <>
      <PageHeader
        title="Regras dos Módulos"
        subtitle="Obrigatórios, opcionais, grade semanal e pesos"
        backHref="/ajustes"
      />

      <div className={styles.page}>
        <div className={styles.tabBar} role="tablist" aria-label="Módulo">
          {MODULE_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`${styles.tabBtn} ${tab === t.key ? styles.tabActive : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <ModuleRulesEditor moduleKey={tab} />
      </div>
    </>
  );
}
