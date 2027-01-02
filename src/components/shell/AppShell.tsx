'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  BarChart3,
  Bot,
  CalendarDays,
  Database,
  Droplets,
  Home,
  LayoutGrid,
  Lock,
  LogOut,
  MoreHorizontal,
  Palette,
  Pill,
  Plus,
  Settings,
  ShieldCheck,
  ShoppingCart,
  UserCog,
  X,
} from 'lucide-react';
import { getProfileInitials, getRoleLabel } from '@/core/auth/localProfiles';
import { useAppearance } from '@/core/AppearanceProvider';
import {
  FINANCE_CATEGORIES,
  formatCentsToMaskedInput,
  getFinanceCategoryLabel,
  parseMaskedInputToCents,
  type FinanceTxType,
} from '@/core/finances/money';
import { useHub } from '@/core/HubProvider';
import { findActiveModuleByPathname, HUB_MODULE_MAP } from '@/core/modules/registry';
import { useHubBackNavigation, useTrackHubHistory } from '@/core/navigation/useHubBackNavigation';
import { useSession } from '@/core/SessionProvider';
import { WORKOUT_SLOTS, WORKOUT_SPLITS, type WorkoutSlotKey } from '@/core/sprint2/academia';
import { MEAL_SLOTS, type MealSlotKey } from '@/core/sprint2/companero';
import { SHOPPING_CATEGORIES, type ShoppingCategoryKey } from '@/core/sprint3/inara';
import { CALENDAR_CATEGORIES, type CalendarCategoryKey } from '@/core/sprint3/calendar';
import { detectAvencaShift, type AvencaShift } from '@/core/sprint4/avenca';
import { BrandMark } from '@/components/ui/BrandMark';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';
import { useLoadingGate } from '@/core/ui/useLoadingGate';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { ModuleBrandLogo, ModuleIcon, ModuleSubIcon } from './moduleIcons';
import styles from './AppShell.module.scss';

type QuickPanel =
  | 'menu'
  | 'treino'
  | 'refeicao'
  | 'leitura'
  | 'avenca'
  | 'inara_task'
  | 'shopping'
  | 'calendar'
  | 'financas';

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  useTrackHubHistory(pathname);
  const goBack = useHubBackNavigation('/');
  const { logicalToday, completeAvencaTurn } = useHub();
  const {
    authUser,
    isModuleAllowed,
    pendingAiCount,
    pendingOfflineCount,
    flushOfflineNow,
    undoToast,
    undoBusy,
    undoCheckin,
    dismissUndoToast,
    sendCheckin,
    progressData,
    notifyDataChanged,
    refreshProgress,
    showUndoToast,
    logout,
  } = useSession();

  const { effectiveAppearance } = useAppearance();
  const monogramChar = (effectiveAppearance.greetingName || authUser?.displayName || 'H').charAt(0);
  const isAdminMode = authUser?.role === 'admin';
  const canUseHousehold = !isAdminMode && authUser?.inHousehold === true && isModuleAllowed('inara');

  const [quickOpen, setQuickOpen] = useState(false);
  const [quickPanel, setQuickPanel] = useState<QuickPanel>('menu');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState('');
  const [moduleMoreOpen, setModuleMoreOpen] = useState(false);

  // Quick Avenca mini-form
  const [avShift, setAvShift] = useState<AvencaShift>(() => detectAvencaShift(new Date()));

  // Quick treino mini-form
  const [wkSlot, setWkSlot] = useState<WorkoutSlotKey>('manha');
  const [wkSplit, setWkSplit] = useState<string>('Superiores');

  // Quick refeição mini-form
  const [mlSlot, setMlSlot] = useState<MealSlotKey>('almoco');
  const [mlTitle, setMlTitle] = useState('');
  const [mlKcal, setMlKcal] = useState('');
  const [mlProtein, setMlProtein] = useState('');

  // Quick leitura mini-form
  const [rdPages, setRdPages] = useState('15');

  // Quick Inara task mini-form
  const [inTitle, setInTitle] = useState('');
  const [inDue, setInDue] = useState('');

  // Quick shopping mini-form
  const [shName, setShName] = useState('');
  const [shCat, setShCat] = useState<ShoppingCategoryKey>('mercado');

  // Quick calendar event mini-form
  const [calTitle, setCalTitle] = useState('');
  const [calDate, setCalDate] = useState('');
  const [calTime, setCalTime] = useState('');
  const [calCat, setCalCat] = useState<CalendarCategoryKey>('pessoal');

  // Quick finance entry mini-form
  const [finType, setFinType] = useState<FinanceTxType>('expense');
  const [finTitle, setFinTitle] = useState('');
  const [finMasked, setFinMasked] = useState('0,00');
  const [finCategory, setFinCategory] = useState('alimentacao');
  const [finHousehold, setFinHousehold] = useState(false);

  const isHome = pathname === '/';
  const isCalendario = pathname === HUB_MODULE_MAP.calendario.route;
  const isApps = pathname === '/apps' || pathname === '/modulos';
  const isProgresso = pathname === '/progresso' || pathname === HUB_MODULE_MAP.metas.route;
  const isIa = pathname === '/ia';
  const isAjustes = pathname.startsWith('/ajustes') || pathname === '/sistema';

  const activeModule = isAdminMode ? null : findActiveModuleByPathname(pathname);
  const activeSubNav = activeModule?.subNav && activeModule.subNav.length > 0 ? activeModule.subNav : null;
  const primarySubNav = activeSubNav ? activeSubNav.filter((item) => item.primary) : [];
  const secondarySubNav = activeSubNav ? activeSubNav.filter((item) => !item.primary) : [];
  const isSubNavActive = (itemHref: string) => {
    if (!activeModule) return false;
    if (itemHref === activeModule.route) return pathname === itemHref;
    return pathname === itemHref || pathname.startsWith(`${itemHref}/`);
  };

  function openQuickSheet() {
    setQuickPanel('menu');
    setQuickError('');
    setQuickOpen(true);
  }

  function closeQuickSheet() {
    setQuickOpen(false);
    setQuickPanel('menu');
    setQuickError('');
  }

  async function handleQuickFinanceSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amountCents = parseMaskedInputToCents(finMasked);
    if (quickBusy || !finTitle.trim() || amountCents <= 0) return;
    setQuickBusy(true);
    setQuickError('');
    try {
      const res = await fetch('/api/financas/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          txType: finType,
          title: finTitle.trim(),
          amountCents,
          category: finCategory,
          txDate: logicalToday,
          status: 'paid',
          isHousehold: finHousehold,
          splitCount: finHousehold ? 2 : 1,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setQuickError(json.error ?? 'Erro ao salvar lançamento financeiro.');
        return;
      }
      setFinTitle('');
      setFinMasked('0,00');
      setFinHousehold(false);
      closeQuickSheet();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setQuickError('Sem conexão para salvar lançamento.');
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleQuickCreatine() {
    if (quickBusy) return;
    setQuickBusy(true);
    setQuickError('');
    try {
      const res = await fetch('/api/academia/creatine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessDate: logicalToday }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        eventId?: string;
        clientEventId?: string;
        deduplicated?: boolean;
      };
      if (res.ok && json.ok) {
        closeQuickSheet();
        if (json.clientEventId || json.eventId) {
          showUndoToast({
            clientEventId: json.clientEventId ?? json.eventId!,
            label: json.deduplicated ? 'Creatina já registrada hoje' : 'Creatina registrada',
            moduleId: 'academia',
            queued: false,
          });
        }
        notifyDataChanged();
        void refreshProgress();
        return;
      }
      setQuickError('Não foi possível registrar a creatina agora.');
    } catch {
      closeQuickSheet();
      await sendCheckin({
        moduleId: 'academia',
        label: 'Creatina',
        points: 1,
        logicalDate: logicalToday,
        actionType: 'creatina',
      });
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleQuickWater() {
    if (quickBusy) return;
    setQuickBusy(true);
    setQuickError('');
    try {
      const res = await fetch('/api/companero/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logType: 'water',
          waterMl: 250,
          businessDate: logicalToday,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        eventId?: string;
        clientEventId?: string;
      };
      if (res.ok && json.ok) {
        closeQuickSheet();
        if (json.clientEventId || json.eventId) {
          showUndoToast({
            clientEventId: json.clientEventId ?? json.eventId!,
            label: '+250 ml água',
            moduleId: 'companero',
            queued: false,
          });
        }
        notifyDataChanged();
        void refreshProgress();
        return;
      }
      setQuickError('Não foi possível registrar a água.');
    } catch {
      closeQuickSheet();
      await sendCheckin({
        moduleId: 'companero',
        label: '+250 ml água',
        points: 1,
        logicalDate: logicalToday,
        actionType: 'hidratacao',
      });
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleQuickWorkoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (quickBusy) return;
    setQuickBusy(true);
    setQuickError('');
    try {
      const res = await fetch('/api/academia/workouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessDate: logicalToday,
          sessionSlot: wkSlot,
          splitLabel: wkSplit,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        eventId?: string;
        clientEventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setQuickError(json.error ?? 'Erro ao registrar treino.');
        return;
      }
      closeQuickSheet();
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: `Treino: ${wkSplit}`,
          moduleId: 'academia',
          queued: false,
        });
      }
      notifyDataChanged();
      void refreshProgress();
    } catch {
      closeQuickSheet();
      await sendCheckin({
        moduleId: 'academia',
        label: `Treino: ${wkSplit}`,
        points: 3,
        logicalDate: logicalToday,
        actionType: 'treino',
      });
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleQuickMealSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (quickBusy || !mlTitle.trim()) return;
    setQuickBusy(true);
    setQuickError('');
    try {
      const res = await fetch('/api/companero/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logType: 'meal',
          mealSlot: mlSlot,
          title: mlTitle.trim(),
          kcal: Number(mlKcal) || 0,
          proteinG: Number(mlProtein.replace(',', '.')) || 0,
          businessDate: logicalToday,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        eventId?: string;
        clientEventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setQuickError(json.error ?? 'Erro ao registrar refeição.');
        return;
      }
      const label = mlTitle.trim();
      setMlTitle('');
      setMlKcal('');
      setMlProtein('');
      closeQuickSheet();
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label,
          moduleId: 'companero',
          queued: false,
        });
      }
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setQuickError('Sem conexão para salvar refeição detalhada.');
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleQuickReadingSubmit(e: React.FormEvent) {
    e.preventDefault();
    const activeBookId = progressData?.todayModulesSummary.leitura.activeBookId;
    if (!activeBookId || quickBusy) return;
    const pages = Math.max(1, Math.round(Number(rdPages) || 0));
    setQuickBusy(true);
    setQuickError('');
    try {
      const res = await fetch('/api/leitura/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId: activeBookId,
          mode: 'pages_read',
          value: pages,
          businessDate: logicalToday,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        eventId?: string;
        clientEventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setQuickError(json.error ?? 'Erro ao registrar leitura.');
        return;
      }
      closeQuickSheet();
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: `Leitura (+${pages} págs)`,
          moduleId: 'leitura',
          queued: false,
        });
      }
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setQuickError('Sem conexão para registrar leitura.');
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleQuickInaraTaskSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (quickBusy || !inTitle.trim()) return;
    setQuickBusy(true);
    setQuickError('');
    try {
      const res = await fetch('/api/inara/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: inTitle.trim(),
          dueDate: inDue || logicalToday,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setQuickError(json.error ?? 'Erro ao criar tarefa na Inara.');
        return;
      }
      setInTitle('');
      setInDue('');
      closeQuickSheet();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setQuickError('Sem conexão para criar tarefa.');
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleQuickShoppingSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (quickBusy || !shName.trim()) return;
    setQuickBusy(true);
    setQuickError('');
    try {
      const res = await fetch('/api/inara/shopping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: shName.trim(),
          category: shCat,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setQuickError(json.error ?? 'Erro ao adicionar item.');
        return;
      }
      setShName('');
      closeQuickSheet();
      notifyDataChanged();
    } catch {
      setQuickError('Sem conexão para adicionar item.');
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleQuickCalendarSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (quickBusy || !calTitle.trim()) return;
    setQuickBusy(true);
    setQuickError('');
    try {
      const res = await fetch('/api/calendar/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: calTitle.trim(),
          eventDate: calDate || logicalToday,
          startTime: calTime || null,
          category: calCat,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setQuickError(json.error ?? 'Erro ao criar compromisso.');
        return;
      }
      setCalTitle('');
      setCalDate('');
      setCalTime('');
      closeQuickSheet();
      notifyDataChanged();
    } catch {
      setQuickError('Sem conexão para criar compromisso.');
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleQuickAvencaSubmit(selectedShift: AvencaShift) {
    if (quickBusy) return;
    setQuickBusy(true);
    setQuickError('');
    const label = `Avenca · ${selectedShift === 'manha' ? 'Manhã' : 'Noite'}`;
    try {
      const res = await fetch('/api/avenca/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessDate: logicalToday,
          shift: selectedShift,
          mode: 'unassisted',
          completedStepIds: [],
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        eventId?: string;
        clientEventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setQuickError(json.error ?? 'Erro ao salvar rotina Avenca.');
        return;
      }
      closeQuickSheet();
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label,
          moduleId: 'avenca',
          queued: false,
        });
      }
      notifyDataChanged();
      void refreshProgress();
    } catch {
      completeAvencaTurn(selectedShift);
      closeQuickSheet();
      await sendCheckin({
        moduleId: 'avenca',
        label,
        points: 2,
        logicalDate: logicalToday,
        actionType: selectedShift === 'manha' ? 'rotina_manha' : 'rotina_noite',
      });
    } finally {
      setQuickBusy(false);
    }
  }

  return (
    <div className={styles.viewport} data-module-theme={activeModule?.themeKey}>
      <aside className={styles.sidebar} aria-label="Navegação lateral">
        <div className={styles.brandRow}>
          <span className={styles.brandMark} aria-hidden="true">
            {activeModule?.themeKey ? (
              <ModuleBrandLogo logoKey={activeModule.logoIconKey} size={19} />
            ) : (
              <BrandMark icon={effectiveAppearance.brandIcon} monogramChar={monogramChar} size={19} />
            )}
          </span>
          <span className={styles.brandName}>
            {activeModule?.themeKey ? activeModule.shortLabel ?? activeModule.label : 'Hub'}
          </span>
        </div>

        {activeSubNav && activeModule ? (
          <>
            <button type="button" onClick={goBack} className={styles.sideBackBtn}>
              <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
              <span>Voltar</span>
            </button>
            <div className={styles.sideModuleBadge}>
              <ModuleIcon id={activeModule.iconKey} size={17} />
              <span>{activeModule.label}</span>
            </div>
          </>
        ) : isAdminMode ? (
          <div className={styles.adminBanner} role="status">
            <strong>Modo Administrativo</strong> — troque para seu perfil pessoal para registrar hábitos e usar os módulos.
          </div>
        ) : (
          <button
            type="button"
            className={styles.sideQuickBtn}
            onClick={openQuickSheet}
          >
            <Plus size={18} strokeWidth={2.25} aria-hidden="true" />
            <span>Registro rápido</span>
          </button>
        )}

        <nav className={styles.sideNav} aria-label="Seções principais">
          {isAdminMode ? (
            <>
              <Link
                href="/ajustes/admin"
                className={`${styles.sideNavItem} ${pathname === '/ajustes/admin' ? styles.sideNavActive : ''}`}
                aria-current={pathname === '/ajustes/admin' ? 'page' : undefined}
              >
                <span className={styles.sideNavLeft}>
                  <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Usuários</span>
                </span>
              </Link>
              <Link
                href="/ajustes/modulos"
                className={`${styles.sideNavItem} ${pathname === '/ajustes/modulos' ? styles.sideNavActive : ''}`}
                aria-current={pathname === '/ajustes/modulos' ? 'page' : undefined}
              >
                <span className={styles.sideNavLeft}>
                  <LayoutGrid size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Módulos ativos</span>
                </span>
              </Link>
              <Link
                href="/ajustes/seguranca"
                className={`${styles.sideNavItem} ${pathname === '/ajustes/seguranca' ? styles.sideNavActive : ''}`}
                aria-current={pathname === '/ajustes/seguranca' ? 'page' : undefined}
              >
                <span className={styles.sideNavLeft}>
                  <Lock size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Segurança</span>
                </span>
              </Link>
              <Link
                href="/ia"
                className={`${styles.sideNavItem} ${isIa ? styles.sideNavActive : ''}`}
                aria-current={isIa ? 'page' : undefined}
              >
                <span className={styles.sideNavLeft}>
                  <Bot size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Sistema &amp; IA</span>
                </span>
              </Link>
              <Link
                href="/ajustes/dados"
                className={`${styles.sideNavItem} ${pathname === '/ajustes/dados' ? styles.sideNavActive : ''}`}
                aria-current={pathname === '/ajustes/dados' ? 'page' : undefined}
              >
                <span className={styles.sideNavLeft}>
                  <Database size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Dados &amp; Backup</span>
                </span>
              </Link>
              <Link
                href="/ajustes/aparencia"
                className={`${styles.sideNavItem} ${pathname === '/ajustes/aparencia' ? styles.sideNavActive : ''}`}
                aria-current={pathname === '/ajustes/aparencia' ? 'page' : undefined}
              >
                <span className={styles.sideNavLeft}>
                  <Palette size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Aparência</span>
                </span>
              </Link>
              <Link
                href="/ajustes/geral"
                className={`${styles.sideNavItem} ${pathname === '/ajustes/geral' ? styles.sideNavActive : ''}`}
                aria-current={pathname === '/ajustes/geral' ? 'page' : undefined}
              >
                <span className={styles.sideNavLeft}>
                  <UserCog size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Conta</span>
                </span>
              </Link>
            </>
          ) : activeSubNav && activeModule ? (
            <>
              {activeSubNav.map((item) => {
                const current = isSubNavActive(item.href);
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={`${styles.sideNavItem} ${current ? styles.sideNavActive : ''}`}
                    aria-current={current ? 'page' : undefined}
                  >
                    <span className={styles.sideNavLeft}>
                      <ModuleSubIcon iconKey={item.iconKey} size={18} />
                      <span>{item.label}</span>
                    </span>
                  </Link>
                );
              })}
            </>
          ) : (
            <>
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

              {isModuleAllowed('calendario') ? (
                <Link
                  href="/calendario"
                  className={`${styles.sideNavItem} ${isCalendario ? styles.sideNavActive : ''}`}
                  aria-current={isCalendario ? 'page' : undefined}
                >
                  <span className={styles.sideNavLeft}>
                    <CalendarDays size={18} strokeWidth={1.75} aria-hidden="true" />
                    <span>Calendário</span>
                  </span>
                </Link>
              ) : null}

              <Link
                href="/apps"
                className={`${styles.sideNavItem} ${isApps ? styles.sideNavActive : ''}`}
                aria-current={isApps ? 'page' : undefined}
              >
                <span className={styles.sideNavLeft}>
                  <LayoutGrid size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Módulos</span>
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
            </>
          )}
        </nav>

        <div className={styles.sideFooter}>
          <div className={styles.sideUser}>
            <span
              className={`${styles.sideAvatar} ${
                isAdminMode ? styles.sideAvatarAdmin : ''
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
        {isAdminMode ? (
          <div className={`${styles.adminBanner} ${styles.adminBannerTop}`} role="status">
            <strong>Modo Administrativo</strong> — troque para seu perfil pessoal para registrar hábitos e usar os módulos.
          </div>
        ) : pendingOfflineCount > 0 ? (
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

        {!isAdminMode && undoToast ? (
          <div className={styles.toastWrap} role="status" aria-live="polite">
            <div
              className={`${styles.toast} ${
                undoToast.kind === 'info'
                  ? styles.toastInfo
                  : undoToast.kind === 'error'
                  ? styles.toastError
                  : ''
              }`}
            >
              <span className={styles.toastText}>
                {undoToast.label}
                {undoToast.queued ? ' (fila offline)' : ''}
              </span>
              <div className={styles.toastActions}>
                {undoToast.kind !== 'info' && undoToast.kind !== 'error' && undoToast.clientEventId ? (
                  <button
                    type="button"
                    className={styles.toastUndoBtn}
                    disabled={undoBusy}
                    onClick={() => void undoCheckin(undoToast.clientEventId)}
                  >
                    {undoBusy ? 'Desfazendo...' : 'Desfazer'}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={styles.toastCloseBtn}
                  onClick={dismissUndoToast}
                  aria-label="Dispensar aviso"
                >
                  <X size={16} strokeWidth={2} />
                </button>
              </div>
              <div className={styles.toastProgressTrack} aria-hidden="true">
                <div
                  key={undoToast.id ?? undoToast.clientEventId}
                  className={styles.toastProgressBar}
                  style={{ animationDuration: `${undoToast.durationMs ?? 4000}ms` }}
                />
              </div>
            </div>
          </div>
        ) : null}

        <div className={styles.navWrap}>
          {activeSubNav && activeModule ? (
            <nav
              className={styles.nav}
              style={{
                gridTemplateColumns: `repeat(${
                  1 +
                  Math.min(4, primarySubNav.length) +
                  (secondarySubNav.length > 0 ? 1 : 0)
                }, minmax(0, 1fr))`,
              }}
              aria-label={`Navegação de ${activeModule.label}`}
            >
              <button type="button" onClick={goBack} className={styles.navItem}>
                <ArrowLeft size={19} strokeWidth={1.75} aria-hidden="true" />
                <span>Voltar</span>
              </button>
              {primarySubNav.slice(0, 4).map((item) => {
                const current = isSubNavActive(item.href);
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={`${styles.navItem} ${current ? styles.navActive : ''}`}
                    aria-current={current ? 'page' : undefined}
                  >
                    <ModuleSubIcon iconKey={item.iconKey} size={19} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {secondarySubNav.length > 0 ? (
                <button
                  type="button"
                  className={`${styles.navItem} ${
                    secondarySubNav.some((s) => isSubNavActive(s.href)) ? styles.navActive : ''
                  }`}
                  onClick={() => setModuleMoreOpen(true)}
                  aria-expanded={moduleMoreOpen}
                >
                  <MoreHorizontal size={19} strokeWidth={1.75} aria-hidden="true" />
                  <span>Mais</span>
                </button>
              ) : null}
            </nav>
          ) : (
            <nav className={styles.nav} aria-label="Navegação principal">
              {isAdminMode ? (
                <>
                  <Link
                    href="/ajustes/admin"
                    className={`${styles.navItem} ${pathname === '/ajustes/admin' ? styles.navActive : ''}`}
                  >
                    <ShieldCheck size={20} strokeWidth={1.75} aria-hidden="true" />
                    <span>Usuários</span>
                  </Link>
                  <Link
                    href="/ia"
                    className={`${styles.navItem} ${isIa ? styles.navActive : ''}`}
                  >
                    <Bot size={20} strokeWidth={1.75} aria-hidden="true" />
                    <span>IA</span>
                  </Link>
                  <Link
                    href="/ajustes/dados"
                    className={`${styles.navItem} ${pathname === '/ajustes/dados' ? styles.navActive : ''}`}
                  >
                    <Database size={20} strokeWidth={1.75} aria-hidden="true" />
                    <span>Dados</span>
                  </Link>
                  <Link
                    href="/ajustes/aparencia"
                    className={`${styles.navItem} ${pathname === '/ajustes/aparencia' ? styles.navActive : ''}`}
                  >
                    <Palette size={20} strokeWidth={1.75} aria-hidden="true" />
                    <span>Visual</span>
                  </Link>
                  <Link
                    href="/ajustes/geral"
                    className={`${styles.navItem} ${pathname === '/ajustes/geral' ? styles.navActive : ''}`}
                  >
                    <UserCog size={20} strokeWidth={1.75} aria-hidden="true" />
                    <span>Conta</span>
                  </Link>
                </>
              ) : (
                <>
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
                    <span>Módulos</span>
                  </Link>

                  <div className={styles.fabCell}>
                    <button
                      type="button"
                      className={styles.fabBtn}
                      onClick={openQuickSheet}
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
                </>
              )}
            </nav>
          )}
        </div>

        <Sheet
          open={!isAdminMode && quickOpen}
          onClose={closeQuickSheet}
          title={
            quickPanel === 'treino'
              ? 'Registrar treino'
              : quickPanel === 'refeicao'
              ? 'Refeição rápida'
              : quickPanel === 'leitura'
              ? 'Registrar leitura'
              : quickPanel === 'avenca'
              ? 'Rotina Avenca'
              : quickPanel === 'inara_task'
              ? 'Nova tarefa na Inara'
              : quickPanel === 'shopping'
              ? 'Item de compra'
              : quickPanel === 'calendar'
              ? 'Novo compromisso'
              : 'Registro rápido'
          }
        >
          {quickError ? <p className={styles.quickError}>{quickError}</p> : null}

          {quickPanel === 'menu' ? (
            <div className={styles.quickList}>
              {isModuleAllowed('academia') ? (
                <button
                  type="button"
                  className={styles.quickRow}
                  onClick={() => void handleQuickCreatine()}
                  disabled={quickBusy}
                >
                  <span className={styles.quickLeft}>
                    <span className={styles.quickIconBox}>
                      <Pill size={17} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className={styles.quickLabel}>
                      {progressData?.todayModulesSummary.academia.creatineDone
                        ? 'Creatina (feita hoje)'
                        : 'Creatina'}
                    </span>
                  </span>
                  <span className={styles.quickMeta}>+1 pt</span>
                </button>
              ) : null}

              {isModuleAllowed('companero') ? (
                <button
                  type="button"
                  className={styles.quickRow}
                  onClick={() => void handleQuickWater()}
                  disabled={quickBusy}
                >
                  <span className={styles.quickLeft}>
                    <span className={styles.quickIconBox}>
                      <Droplets size={17} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className={styles.quickLabel}>+250 ml água</span>
                  </span>
                  <span className={styles.quickMeta}>+1 pt</span>
                </button>
              ) : null}

              {isModuleAllowed('academia') ? (
                <button
                  type="button"
                  className={styles.quickRow}
                  onClick={() => {
                    setQuickError('');
                    setQuickPanel('treino');
                  }}
                >
                  <span className={styles.quickLeft}>
                    <span className={styles.quickIconBox}>
                      <ModuleIcon id="academia" />
                    </span>
                    <span className={styles.quickLabel}>Registrar treino</span>
                  </span>
                  <span className={styles.quickMeta}>+3 pts</span>
                </button>
              ) : null}

              {isModuleAllowed('companero') ? (
                <button
                  type="button"
                  className={styles.quickRow}
                  onClick={() => {
                    setQuickError('');
                    setQuickPanel('refeicao');
                  }}
                >
                  <span className={styles.quickLeft}>
                    <span className={styles.quickIconBox}>
                      <ModuleIcon id="companero" />
                    </span>
                    <span className={styles.quickLabel}>Refeição rápida</span>
                  </span>
                  <span className={styles.quickMeta}>+1 pt</span>
                </button>
              ) : null}

              {isModuleAllowed('leitura') ? (
                <button
                  type="button"
                  className={styles.quickRow}
                  onClick={() => {
                    setQuickError('');
                    setQuickPanel('leitura');
                  }}
                >
                  <span className={styles.quickLeft}>
                    <span className={styles.quickIconBox}>
                      <ModuleIcon id="leitura" />
                    </span>
                    <span className={styles.quickLabel}>Registrar leitura</span>
                  </span>
                  <span className={styles.quickMeta}>+2 pts</span>
                </button>
              ) : null}

              {canUseHousehold ? (
                <>
                  <button
                    type="button"
                    className={styles.quickRow}
                    onClick={() => {
                      setQuickError('');
                      setInDue(logicalToday);
                      setQuickPanel('inara_task');
                    }}
                  >
                    <span className={styles.quickLeft}>
                      <span className={styles.quickIconBox}>
                        <ModuleIcon id="inara" />
                      </span>
                      <span className={styles.quickLabel}>Nova tarefa na Inara</span>
                    </span>
                    <span className={styles.quickMeta}>Casa</span>
                  </button>

                  <button
                    type="button"
                    className={styles.quickRow}
                    onClick={() => {
                      setQuickError('');
                      setQuickPanel('shopping');
                    }}
                  >
                    <span className={styles.quickLeft}>
                      <span className={styles.quickIconBox}>
                        <ShoppingCart size={17} strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <span className={styles.quickLabel}>Item de compra</span>
                    </span>
                    <span className={styles.quickMeta}>Inara</span>
                  </button>
                </>
              ) : null}

              {isModuleAllowed('calendario') ? (
                <button
                  type="button"
                  className={styles.quickRow}
                  onClick={() => {
                    setQuickError('');
                    setCalDate(logicalToday);
                    setQuickPanel('calendar');
                  }}
                >
                  <span className={styles.quickLeft}>
                    <span className={styles.quickIconBox}>
                      <CalendarDays size={17} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className={styles.quickLabel}>Novo compromisso</span>
                  </span>
                  <span className={styles.quickMeta}>Agenda</span>
                </button>
              ) : null}

              {isModuleAllowed('avenca') ? (
                <button
                  type="button"
                  className={styles.quickRow}
                  onClick={() => {
                    setQuickError('');
                    setAvShift(detectAvencaShift(new Date()));
                    setQuickPanel('avenca');
                  }}
                >
                  <span className={styles.quickLeft}>
                    <span className={styles.quickIconBox}>
                      <ModuleIcon id="avenca" />
                    </span>
                    <span className={styles.quickLabel}>Rotina Avenca (Manhã / Noite)</span>
                  </span>
                  <span className={styles.quickMeta}>+2 pts</span>
                </button>
              ) : null}

              {HUB_MODULE_MAP.financas.supportsQuickAdd && isModuleAllowed('financas') ? (
                <button
                  type="button"
                  className={styles.quickRow}
                  onClick={() => {
                    setQuickError('');
                    setQuickPanel('financas');
                  }}
                >
                  <span className={styles.quickLeft}>
                    <span className={styles.quickIconBox}>
                      <ModuleIcon id="financas" />
                    </span>
                    <span className={styles.quickLabel}>Lançamento financeiro</span>
                  </span>
                  <span className={styles.quickMeta}>Finanças</span>
                </button>
              ) : null}
            </div>
          ) : quickPanel === 'financas' ? (
            <form onSubmit={(e) => void handleQuickFinanceSubmit(e)} className={styles.quickForm}>
              <div className={styles.quickChipRow}>
                <button
                  type="button"
                  className={`${styles.quickChip} ${finType === 'expense' ? styles.quickChipActive : ''}`}
                  onClick={() => setFinType('expense')}
                >
                  Saída
                </button>
                <button
                  type="button"
                  className={`${styles.quickChip} ${finType === 'income' ? styles.quickChipActive : ''}`}
                  onClick={() => setFinType('income')}
                >
                  Entrada
                </button>
              </div>
              <input
                type="text"
                className={styles.quickInput}
                placeholder="Descrição (ex.: Café, Mercado)"
                value={finTitle}
                onChange={(e) => setFinTitle(e.target.value)}
                required
              />
              <div className={styles.quickRow2}>
                <input
                  type="text"
                  inputMode="numeric"
                  className={styles.quickInput}
                  placeholder="0,00"
                  value={finMasked}
                  onChange={(e) =>
                    setFinMasked(formatCentsToMaskedInput(parseMaskedInputToCents(e.target.value)))
                  }
                  required
                />
                <select
                  className={styles.quickInput}
                  value={finCategory}
                  onChange={(e) => setFinCategory(e.target.value)}
                >
                  {FINANCE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {getFinanceCategoryLabel(c)}
                    </option>
                  ))}
                </select>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)' }}>
                <input
                  type="checkbox"
                  checked={finHousehold}
                  onChange={(e) => setFinHousehold(e.target.checked)}
                />
                <span>Despesa compartilhada da casa</span>
              </label>
              <div className={styles.quickFormActions}>
                <Button variant="ghost" onClick={() => setQuickPanel('menu')}>
                  Voltar
                </Button>
                <Button type="submit" variant="primary" disabled={quickBusy}>
                  {quickBusy ? 'Salvando...' : 'Salvar lançamento'}
                </Button>
              </div>
            </form>
          ) : quickPanel === 'avenca' ? (
            <div className={styles.quickForm}>
              <div className={styles.quickChipRow}>
                <button
                  type="button"
                  className={`${styles.quickChip} ${avShift === 'manha' ? styles.quickChipActive : ''}`}
                  onClick={() => setAvShift('manha')}
                >
                  Manhã
                </button>
                <button
                  type="button"
                  className={`${styles.quickChip} ${avShift === 'noite' ? styles.quickChipActive : ''}`}
                  onClick={() => setAvShift('noite')}
                >
                  Noite
                </button>
              </div>
              <div className={styles.quickFormActions}>
                <Button variant="ghost" onClick={() => setQuickPanel('menu')}>
                  Voltar
                </Button>
                <Button
                  variant="primary"
                  disabled={quickBusy}
                  onClick={() => void handleQuickAvencaSubmit(avShift)}
                >
                  {quickBusy
                    ? 'Salvando...'
                    : `Concluir ${avShift === 'manha' ? 'Manhã' : 'Noite'}`}
                </Button>
              </div>
            </div>
          ) : quickPanel === 'treino' ? (
            <form onSubmit={(e) => void handleQuickWorkoutSubmit(e)} className={styles.quickForm}>
              <div className={styles.quickChipRow}>
                {WORKOUT_SLOTS.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    className={`${styles.quickChip} ${wkSlot === s.key ? styles.quickChipActive : ''}`}
                    onClick={() => setWkSlot(s.key)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div className={styles.quickChipRow}>
                {WORKOUT_SPLITS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={`${styles.quickChip} ${wkSplit === sp ? styles.quickChipActive : ''}`}
                    onClick={() => setWkSplit(sp)}
                  >
                    {sp}
                  </button>
                ))}
              </div>
              <div className={styles.quickFormActions}>
                <Button variant="ghost" onClick={() => setQuickPanel('menu')}>
                  Voltar
                </Button>
                <Button type="submit" variant="primary" disabled={quickBusy}>
                  {quickBusy ? 'Salvando...' : 'Salvar treino'}
                </Button>
              </div>
            </form>
          ) : quickPanel === 'refeicao' ? (
            <form onSubmit={(e) => void handleQuickMealSubmit(e)} className={styles.quickForm}>
              <div className={styles.quickChipRow}>
                {MEAL_SLOTS.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    className={`${styles.quickChip} ${mlSlot === s.key ? styles.quickChipActive : ''}`}
                    onClick={() => setMlSlot(s.key)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                className={styles.quickInput}
                placeholder="Nome da refeição"
                value={mlTitle}
                onChange={(e) => setMlTitle(e.target.value)}
                required
              />
              <div className={styles.quickRow2}>
                <input
                  type="number"
                  min={0}
                  max={6000}
                  className={styles.quickInput}
                  placeholder="kcal"
                  value={mlKcal}
                  onChange={(e) => setMlKcal(e.target.value)}
                />
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={400}
                  className={styles.quickInput}
                  placeholder="Proteína (g)"
                  value={mlProtein}
                  onChange={(e) => setMlProtein(e.target.value)}
                />
              </div>
              <div className={styles.quickFormActions}>
                <Button variant="ghost" onClick={() => setQuickPanel('menu')}>
                  Voltar
                </Button>
                <Button type="submit" variant="primary" disabled={quickBusy}>
                  {quickBusy ? 'Salvando...' : 'Salvar refeição'}
                </Button>
              </div>
            </form>
          ) : quickPanel === 'inara_task' ? (
            <form onSubmit={(e) => void handleQuickInaraTaskSubmit(e)} className={styles.quickForm}>
              <input
                type="text"
                className={styles.quickInput}
                placeholder="Título da tarefa"
                value={inTitle}
                onChange={(e) => setInTitle(e.target.value)}
                required
              />
              <input
                type="date"
                className={styles.quickInput}
                value={inDue}
                onChange={(e) => setInDue(e.target.value)}
              />
              <div className={styles.quickFormActions}>
                <Button variant="ghost" onClick={() => setQuickPanel('menu')}>
                  Voltar
                </Button>
                <Button type="submit" variant="primary" disabled={quickBusy}>
                  {quickBusy ? 'Salvando...' : 'Criar tarefa'}
                </Button>
              </div>
            </form>
          ) : quickPanel === 'shopping' ? (
            <form onSubmit={(e) => void handleQuickShoppingSubmit(e)} className={styles.quickForm}>
              <input
                type="text"
                className={styles.quickInput}
                placeholder="Item de compra (ex.: Café)"
                value={shName}
                onChange={(e) => setShName(e.target.value)}
                required
              />
              <div className={styles.quickChipRow}>
                {SHOPPING_CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className={`${styles.quickChip} ${shCat === c.key ? styles.quickChipActive : ''}`}
                    onClick={() => setShCat(c.key)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className={styles.quickFormActions}>
                <Button variant="ghost" onClick={() => setQuickPanel('menu')}>
                  Voltar
                </Button>
                <Button type="submit" variant="primary" disabled={quickBusy}>
                  {quickBusy ? 'Salvando...' : 'Adicionar item'}
                </Button>
              </div>
            </form>
          ) : quickPanel === 'calendar' ? (
            <form onSubmit={(e) => void handleQuickCalendarSubmit(e)} className={styles.quickForm}>
              <input
                type="text"
                className={styles.quickInput}
                placeholder="Título do compromisso"
                value={calTitle}
                onChange={(e) => setCalTitle(e.target.value)}
                required
              />
              <div className={styles.quickRow2}>
                <input
                  type="date"
                  className={styles.quickInput}
                  value={calDate}
                  onChange={(e) => setCalDate(e.target.value)}
                  required
                />
                <input
                  type="time"
                  className={styles.quickInput}
                  value={calTime}
                  onChange={(e) => setCalTime(e.target.value)}
                />
              </div>
              <div className={styles.quickChipRow}>
                {CALENDAR_CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className={`${styles.quickChip} ${calCat === c.key ? styles.quickChipActive : ''}`}
                    onClick={() => setCalCat(c.key)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className={styles.quickFormActions}>
                <Button variant="ghost" onClick={() => setQuickPanel('menu')}>
                  Voltar
                </Button>
                <Button type="submit" variant="primary" disabled={quickBusy}>
                  {quickBusy ? 'Salvando...' : 'Salvar compromisso'}
                </Button>
              </div>
            </form>
          ) : (
            <div className={styles.quickForm}>
              {progressData?.todayModulesSummary.leitura.activeBookId ? (
                <form
                  onSubmit={(e) => void handleQuickReadingSubmit(e)}
                  className={styles.quickForm}
                >
                  <p className={styles.quickHint}>
                    Livro ativo:{' '}
                    <strong>{progressData.todayModulesSummary.leitura.activeBookTitle}</strong> (pág.{' '}
                    {progressData.todayModulesSummary.leitura.activeBookCurrentPage}
                    {progressData.todayModulesSummary.leitura.activeBookTotalPages
                      ? `/${progressData.todayModulesSummary.leitura.activeBookTotalPages}`
                      : ''}
                    )
                  </p>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    className={styles.quickInput}
                    placeholder="Páginas lidas"
                    value={rdPages}
                    onChange={(e) => setRdPages(e.target.value)}
                    required
                  />
                  <div className={styles.quickFormActions}>
                    <Button variant="ghost" onClick={() => setQuickPanel('menu')}>
                      Voltar
                    </Button>
                    <Button type="submit" variant="primary" disabled={quickBusy}>
                      {quickBusy ? 'Salvando...' : 'Registrar'}
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <p className={styles.quickHint}>
                    Nenhum livro ativo na estante ainda. Adicione seu primeiro livro em Leitura.
                  </p>
                  <div className={styles.quickFormActions}>
                    <Button variant="ghost" onClick={() => setQuickPanel('menu')}>
                      Voltar
                    </Button>
                    <Link href="/leitura" onClick={closeQuickSheet}>
                      <Button variant="primary">Abrir Leitura</Button>
                    </Link>
                  </div>
                </>
              )}
            </div>
          )}
        </Sheet>

        <Sheet
          open={Boolean(activeModule && secondarySubNav.length > 0 && moduleMoreOpen)}
          onClose={() => setModuleMoreOpen(false)}
          title={activeModule ? `${activeModule.label} · Mais` : 'Mais'}
        >
          {activeModule ? (
            <div className={styles.quickForm}>
              <div className={styles.quickList}>
                {secondarySubNav.map((item) => {
                  const current = isSubNavActive(item.href);
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      className={styles.quickRow}
                      onClick={() => setModuleMoreOpen(false)}
                    >
                      <span className={styles.quickLeft}>
                        <span className={styles.quickIconBox}>
                          <ModuleSubIcon iconKey={item.iconKey} size={17} />
                        </span>
                        <span className={styles.quickLabel}>
                          {item.label}
                          {current ? ' (Atual)' : ''}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>

              <Button
                variant="secondary"
                fullWidth
                onClick={() => {
                  setModuleMoreOpen(false);
                  goBack();
                }}
              >
                <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
                <span>Voltar</span>
              </Button>
            </div>
          ) : null}
        </Sheet>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { authLoaded } = useSession();
  const gate = useLoadingGate(!authLoaded);

  if (!authLoaded) {
    return <HubLoadingScreen variant="fullscreen" label="Abrindo seu Hub..." />;
  }

  return (
    <>
      <AppShellInner>{children}</AppShellInner>
      {gate.mounted ? (
        <HubLoadingScreen variant="fullscreen" label="Abrindo seu Hub..." exiting />
      ) : null}
    </>
  );
}
