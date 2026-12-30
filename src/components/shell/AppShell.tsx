'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CalendarCheck,
  LayoutGrid,
  Settings,
  Target,
  UserRound,
} from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { getEnabledModules } from '@/core/moduleRegistry';
import { Sheet } from '@/components/ui/Sheet';
import { ModuleIcon } from './moduleIcons';
import styles from './AppShell.module.scss';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state } = useHub();
  const [modulesOpen, setModulesOpen] = useState(false);

  const enabledModules = useMemo(
    () => getEnabledModules(state.settings.enabledModules),
    [state.settings.enabledModules]
  );

  const mvpModules = enabledModules.filter((m) => m.tier === 'mvp');
  const otherModules = enabledModules.filter((m) => m.tier !== 'mvp');

  const isHoje = pathname === '/';
  const isMetas = pathname === '/metas';
  const isSistema = pathname === '/sistema';
  const isModuleRoute =
    !isHoje && !isMetas && !isSistema;

  return (
    <div className={styles.viewport}>
      <div className={styles.frame}>
        <main className={styles.main}>{children}</main>

        <div className={styles.navWrap}>
          <nav className={styles.nav} aria-label="Navegação principal">
            <Link
              href="/"
              className={`${styles.navItem} ${isHoje ? styles.navActive : ''}`}
              aria-current={isHoje ? 'page' : undefined}
            >
              <CalendarCheck size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Hoje</span>
            </Link>

            <Link
              href="/metas"
              className={`${styles.navItem} ${isMetas ? styles.navActive : ''}`}
              aria-current={isMetas ? 'page' : undefined}
            >
              <Target size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Metas</span>
            </Link>

            <button
              type="button"
              className={`${styles.navItem} ${isModuleRoute || modulesOpen ? styles.navActive : ''}`}
              onClick={() => setModulesOpen(true)}
              aria-expanded={modulesOpen}
            >
              <LayoutGrid size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Módulos</span>
            </button>

            <Link
              href="/sistema"
              className={`${styles.navItem} ${isSistema ? styles.navActive : ''}`}
              aria-current={isSistema ? 'page' : undefined}
            >
              <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Sistema</span>
            </Link>
          </nav>
        </div>

        <Sheet
          open={modulesOpen}
          onClose={() => setModulesOpen(false)}
          title="Módulos ativos"
        >
          <div className={styles.drawerSection}>
            <h3 className={styles.drawerTitle}>Fluxo completo (MVP)</h3>
            {mvpModules.length > 0 ? (
              <div className={styles.moduleList}>
                {mvpModules.map((mod) => (
                  <Link
                    key={mod.id}
                    href={mod.route}
                    className={styles.moduleRow}
                    onClick={() => setModulesOpen(false)}
                  >
                    <div className={styles.moduleLeft}>
                      <span className={styles.moduleIconBox}>
                        <ModuleIcon id={mod.id} />
                      </span>
                      <span className={styles.moduleCopy}>
                        <span className={styles.moduleName}>{mod.name}</span>
                        <span className={styles.moduleDesc}>{mod.description}</span>
                      </span>
                    </div>
                    <span className={styles.moduleMeta}>
                      {state.settings.moduleWeights[mod.id]} pt
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className={styles.drawerEmpty}>
                Nenhum módulo MVP ativo. Reative em Sistema.
              </p>
            )}
          </div>

          <div className={styles.drawerSection}>
            <h3 className={styles.drawerTitle}>Pontes e previews</h3>
            {otherModules.length > 0 ? (
              <div className={styles.moduleList}>
                {otherModules.map((mod) => (
                  <Link
                    key={mod.id}
                    href={mod.route}
                    className={styles.moduleRow}
                    onClick={() => setModulesOpen(false)}
                  >
                    <div className={styles.moduleLeft}>
                      <span className={styles.moduleIconBox}>
                        <ModuleIcon id={mod.id} />
                      </span>
                      <span className={styles.moduleCopy}>
                        <span className={styles.moduleName}>{mod.name}</span>
                        <span className={styles.moduleDesc}>{mod.description}</span>
                      </span>
                    </div>
                    <span className={styles.moduleMeta}>
                      {mod.countsForStreak
                        ? `${state.settings.moduleWeights[mod.id]} pt`
                        : 'Preview'}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className={styles.drawerEmpty}>
                Nenhum preview ativo no momento.
              </p>
            )}
          </div>

          {state.settings.enabledModules.inara !== false ? (
            <div className={styles.drawerSection}>
              <h3 className={styles.drawerTitle}>Acesso separado</h3>
              <div className={styles.moduleList}>
                <Link
                  href="/inara/morador"
                  className={styles.moduleRow}
                  onClick={() => setModulesOpen(false)}
                >
                  <div className={styles.moduleLeft}>
                    <span className={styles.moduleIconBox}>
                      <UserRound size={18} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className={styles.moduleCopy}>
                      <span className={styles.moduleName}>Visão Morador</span>
                      <span className={styles.moduleDesc}>
                        Rota isolada (/inara/morador) sem menu do Hub.
                      </span>
                    </span>
                  </div>
                </Link>
              </div>
            </div>
          ) : null}
        </Sheet>
      </div>
    </div>
  );
}
