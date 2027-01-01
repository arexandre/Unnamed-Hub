'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Bot,
  Home,
  LayoutGrid,
  LogOut,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { getProfileInitials, getRoleLabel } from '@/core/auth/localProfiles';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import { Sheet } from '@/components/ui/Sheet';
import { ModuleIcon } from './moduleIcons';
import styles from './AppShell.module.scss';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { logicalToday, addWorkout, addMeal, logReading, completeAvencaTurn, simulateLayersLesson } =
    useHub();
  const {
    authUser,
    pendingAiCount,
    pendingOfflineCount,
    flushOfflineNow,
    undoToast,
    undoCheckin,
    dismissUndoToast,
    sendCheckin,
    logout,
  } = useSession();

  const [quickOpen, setQuickOpen] = useState(false);

  const isHome = pathname === '/';
  const isApps = pathname === '/apps';
  const isProgresso = pathname === '/progresso' || pathname === '/metas';
  const isIa = pathname === '/ia';
  const isAjustes = pathname.startsWith('/ajustes') || pathname === '/sistema';

  async function handleQuickAction(
    action: () => void,
    moduleId: 'academia' | 'leitura' | 'avenca' | 'companero' | 'layers',
    label: string,
    points: number
  ) {
    action();
    setQuickOpen(false);
    await sendCheckin({
      moduleId,
      label,
      points,
      logicalDate: logicalToday,
      actionType: 'quick_sheet',
    });
  }

  return (
    <div className={styles.viewport}>
      <aside className={styles.sidebar} aria-label="Navegação lateral">
        <div className={styles.brandRow}>
          <span className={styles.brandMark} aria-hidden="true">
            H
          </span>
          <span className={styles.brandName}>Hub</span>
        </div>

        <button
          type="button"
          className={styles.sideQuickBtn}
          onClick={() => setQuickOpen(true)}
        >
          <Plus size={18} strokeWidth={2.25} aria-hidden="true" />
          <span>Registro rápido</span>
        </button>

        <nav className={styles.sideNav} aria-label="Seções principais">
          <Link
            href="/"
            className={`${styles.sideNavItem} ${isHome ? styles.sideNavActive : ''}`}
            aria-current={isHome ? 'page' : undefined}
          >
            <span className={styles.sideNavLeft}>
              <Home size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>Home</span>
            </span>
          </Link>

          <Link
            href="/apps"
            className={`${styles.sideNavItem} ${isApps ? styles.sideNavActive : ''}`}
            aria-current={isApps ? 'page' : undefined}
          >
            <span className={styles.sideNavLeft}>
              <LayoutGrid size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>Apps</span>
            </span>
          </Link>

          <Link
            href="/progresso"
            className={`${styles.sideNavItem} ${isProgresso ? styles.sideNavActive : ''}`}
            aria-current={isProgresso ? 'page' : undefined}
          >
            <span className={styles.sideNavLeft}>
              <BarChart3 size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>Progresso</span>
            </span>
          </Link>

          {authUser?.aiEnabled ? (
            <Link
              href="/ia"
              className={`${styles.sideNavItem} ${isIa ? styles.sideNavActive : ''}`}
              aria-current={isIa ? 'page' : undefined}
            >
              <span className={styles.sideNavLeft}>
                <Bot size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>Central IA</span>
              </span>
              {pendingAiCount > 0 ? (
                <span className={styles.sideBadge}>{pendingAiCount}</span>
              ) : null}
            </Link>
          ) : null}

          <Link
            href="/ajustes"
            className={`${styles.sideNavItem} ${isAjustes ? styles.sideNavActive : ''}`}
            aria-current={isAjustes ? 'page' : undefined}
          >
            <span className={styles.sideNavLeft}>
              <Settings size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>Ajustes</span>
            </span>
          </Link>
        </nav>

        <div className={styles.sideFooter}>
          <div className={styles.sideUser}>
            <span
              className={`${styles.sideAvatar} ${
                authUser?.role === 'admin' ? styles.sideAvatarAdmin : ''
              }`}
            >
              {getProfileInitials(authUser?.displayName ?? 'U', authUser?.username ?? '')}
            </span>
            <div className={styles.sideUserCopy}>
              <span className={styles.sideUserName}>
                {authUser?.displayName ?? 'Usuário'}
              </span>
              <span className={styles.sideUserRole}>
                {authUser ? getRoleLabel(authUser.role) : 'Carregando'}
              </span>
            </div>
          </div>

          <button
            type="button"
            className={styles.sideLogoutBtn}
            onClick={() => void logout()}
            aria-label="Sair"
            title="Sair"
          >
            <LogOut size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </aside>

      <div className={styles.frame}>
        {pendingOfflineCount > 0 ? (
          <div className={styles.offlineBanner} role="status">
            <span>
              {pendingOfflineCount}{' '}
              {pendingOfflineCount === 1
                ? 'registro pendente de envio'
                : 'registros pendentes de envio'}
            </span>
            <button
              type="button"
              className={styles.offlineBtn}
              onClick={() => void flushOfflineNow()}
            >
              Reenviar
            </button>
          </div>
        ) : null}

        <main className={styles.main}>
          <div className={styles.contentInner}>{children}</div>
        </main>

        {undoToast ? (
          <div className={styles.toastWrap} role="status" aria-live="polite">
            <div className={styles.toast}>
              <span className={styles.toastText}>
                {undoToast.label}
                {undoToast.queued ? ' (fila offline)' : ''}
              </span>
              <div className={styles.toastActions}>
                <button
                  type="button"
                  className={styles.toastUndoBtn}
                  onClick={() => void undoCheckin(undoToast.clientEventId)}
                >
                  Desfazer
                </button>
                <button
                  type="button"
                  className={styles.toastCloseBtn}
                  onClick={dismissUndoToast}
                  aria-label="Dispensar aviso"
                >
                  <X size={16} strokeWidth={2} />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        <div className={styles.navWrap}>
          <nav className={styles.nav} aria-label="Navegação principal">
            <Link
              href="/"
              className={`${styles.navItem} ${isHome ? styles.navActive : ''}`}
              aria-current={isHome ? 'page' : undefined}
            >
              <Home size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Home</span>
            </Link>

            <Link
              href="/apps"
              className={`${styles.navItem} ${isApps ? styles.navActive : ''}`}
              aria-current={isApps ? 'page' : undefined}
            >
              <LayoutGrid size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Apps</span>
            </Link>

            <div className={styles.fabCell}>
              <button
                type="button"
                className={styles.fabBtn}
                onClick={() => setQuickOpen(true)}
                aria-label="Ação rápida"
                aria-expanded={quickOpen}
              >
                <Plus size={22} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <Link
              href="/progresso"
              className={`${styles.navItem} ${isProgresso ? styles.navActive : ''}`}
              aria-current={isProgresso ? 'page' : undefined}
            >
              <BarChart3 size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Progresso</span>
            </Link>

            <Link
              href="/ajustes"
              className={`${styles.navItem} ${isAjustes ? styles.navActive : ''}`}
              aria-current={isAjustes ? 'page' : undefined}
            >
              <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Ajustes</span>
            </Link>
          </nav>
        </div>

        <Sheet
          open={quickOpen}
          onClose={() => setQuickOpen(false)}
          title="Registro rápido"
        >
          <div className={styles.quickList}>
            <button
              type="button"
              className={styles.quickRow}
              onClick={() =>
                void handleQuickAction(
                  () => addWorkout({ type: 'Superiores', turn: 'Manhã', note: '' }),
                  'academia',
                  'Treino registrado',
                  3
                )
              }
            >
              <span className={styles.quickLeft}>
                <span className={styles.quickIconBox}>
                  <ModuleIcon id="academia" />
                </span>
                <span className={styles.quickLabel}>Check-in Academia</span>
              </span>
              <span className={styles.quickMeta}>+3 pts</span>
            </button>

            <button
              type="button"
              className={styles.quickRow}
              onClick={() =>
                void handleQuickAction(
                  () => logReading({ unit: 'pages', amount: 15, note: '' }),
                  'leitura',
                  'Leitura (+15 págs)',
                  2
                )
              }
            >
              <span className={styles.quickLeft}>
                <span className={styles.quickIconBox}>
                  <ModuleIcon id="leitura" />
                </span>
                <span className={styles.quickLabel}>Leitura (+15 págs)</span>
              </span>
              <span className={styles.quickMeta}>+2 pts</span>
            </button>

            <button
              type="button"
              className={styles.quickRow}
              onClick={() =>
                void handleQuickAction(
                  () => completeAvencaTurn('manha'),
                  'avenca',
                  'Avenca concluída',
                  2
                )
              }
            >
              <span className={styles.quickLeft}>
                <span className={styles.quickIconBox}>
                  <ModuleIcon id="avenca" />
                </span>
                <span className={styles.quickLabel}>Concluir Avenca (Manhã)</span>
              </span>
              <span className={styles.quickMeta}>+2 pts</span>
            </button>

            <button
              type="button"
              className={styles.quickRow}
              onClick={() =>
                void handleQuickAction(
                  () => addMeal({ mealLabel: 'Almoço', satiety: 2, note: '' }),
                  'companero',
                  'Refeição (Bem)',
                  1
                )
              }
            >
              <span className={styles.quickLeft}>
                <span className={styles.quickIconBox}>
                  <ModuleIcon id="companero" />
                </span>
                <span className={styles.quickLabel}>Refeição rápida (Bem)</span>
              </span>
              <span className={styles.quickMeta}>+1 pt</span>
            </button>

            <button
              type="button"
              className={styles.quickRow}
              onClick={() =>
                void handleQuickAction(
                  () => simulateLayersLesson('Aula concluída (simulada)', 30),
                  'layers',
                  'Layers (+aula)',
                  2
                )
              }
            >
              <span className={styles.quickLeft}>
                <span className={styles.quickIconBox}>
                  <ModuleIcon id="layers" />
                </span>
                <span className={styles.quickLabel}>Simular aula Layers</span>
              </span>
              <span className={styles.quickMeta}>+2 pts</span>
            </button>
          </div>
        </Sheet>
      </div>
    </div>
  );
}
