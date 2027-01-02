'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { saveKnownProfile } from './auth/localProfiles';
import type { AuthUser } from './auth/types';
import {
  flushCheckinQueue,
  removeFromQueue,
  sendOrQueueCheckin,
  subscribeQueueCount,
} from './offline/checkinQueue';
import {
  DEFAULT_ALLOWED_MODULES,
  isModuleAllowedForUser,
  type PermissionModuleKey,
} from './auth/policies';
import { DEFAULT_MODULE_ORDER } from './settings/catalog';
import type { ResolvedSettingMeta } from './settings/cascade';
import type { ProgressApiResponse } from './sprint2/types';
import { DEFAULT_TIME_WINDOW_TEMPLATES, type TimeWindow } from './timeWindows';
import type { LogicalDate, ModuleId } from './types';

export interface UndoToastState {
  id?: string;
  clientEventId: string;
  label: string;
  moduleId: ModuleId;
  queued: boolean;
  kind?: 'undo' | 'info' | 'error';
  durationMs?: number;
}

interface SessionContextValue {
  authUser: AuthUser | null;
  authLoaded: boolean;
  allowedModules: PermissionModuleKey[];
  isModuleAllowed: (moduleKey: PermissionModuleKey) => boolean;
  pendingAiCount: number;
  settingsValues: Record<string, unknown>;
  settingsMeta: Record<string, ResolvedSettingMeta>;
  timeWindows: TimeWindow[];
  pendingOfflineCount: number;
  undoToast: UndoToastState | null;
  undoBusy: boolean;
  completedModuleTodayMap: Record<string, string>; // moduleId -> latest clientEventId today
  progressData: ProgressApiResponse | null;
  progressLoaded: boolean;
  dataVersion: number;

  refreshServerState: () => Promise<void>;
  refreshProgress: () => Promise<void>;
  notifyDataChanged: () => void;
  showUndoToast: (toast: UndoToastState) => void;
  saveUserSetting: (key: string, value: unknown) => Promise<{ ok: boolean; error?: string }>;
  setTimeWindowsLocal: (windows: TimeWindow[]) => void;
  setPendingAiCount: (count: number) => void;
  flushOfflineNow: () => Promise<void>;
  sendCheckin: (input: {
    moduleId: ModuleId;
    label: string;
    points: number;
    logicalDate: LogicalDate;
    actionType?: string;
    scope?: 'user' | 'household' | 'global';
    payload?: Record<string, unknown>;
  }) => Promise<{ clientEventId: string; synced: boolean; queued: boolean }>;
  undoCheckin: (clientEventId?: string) => Promise<boolean>;
  dismissUndoToast: () => void;
  markModuleCheckedLocally: (moduleId: ModuleId, clientEventId: string) => void;
  logout: () => Promise<void>;
}

const FALLBACK_WINDOWS: TimeWindow[] = DEFAULT_TIME_WINDOW_TEMPLATES.map((t, idx) => ({
  id: `tw_local_${idx}`,
  userId: 'local',
  name: t.name,
  startHhmm: t.startHhmm,
  endHhmm: t.endHhmm,
  moduleIds: t.moduleIds,
  sortOrder: t.sortOrder,
  isActive: true,
}));

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [allowedModules, setAllowedModules] = useState<PermissionModuleKey[]>([
    ...DEFAULT_ALLOWED_MODULES,
  ]);
  const [pendingAiCount, setPendingAiCount] = useState(0);
  const [settingsValues, setSettingsValues] = useState<Record<string, unknown>>({
    'modules.order': DEFAULT_MODULE_ORDER,
    'modules.highlight_current_window': true,
    'home.hide_cutoff_notice': false,
    'gamification.xp_levels_enabled': true,
    'gamification.achievements_enabled': true,
    'gamification.ai_missions_enabled': false,
    'gamification.household_scoreboard_enabled': true,
    'streak.daily_floor': 4,
    'streak.daily_full_goal': 7,
  });
  const [settingsMeta, setSettingsMeta] = useState<Record<string, ResolvedSettingMeta>>({});
  const [timeWindows, setTimeWindows] = useState<TimeWindow[]>(FALLBACK_WINDOWS);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [completedModuleTodayMap, setCompletedModuleTodayMap] = useState<Record<string, string>>({});
  const [progressData, setProgressData] = useState<ProgressApiResponse | null>(null);
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  const isModuleAllowed = useCallback(
    (moduleKey: PermissionModuleKey) => isModuleAllowedForUser(allowedModules, moduleKey),
    [allowedModules]
  );

  const notifyDataChanged = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const showUndoToast = useCallback((toast: UndoToastState) => {
    const durationMs = toast.durationMs ?? 4000;
    const kind = toast.kind ?? 'undo';
    setUndoToast({
      ...toast,
      id: toast.id ?? `${toast.clientEventId || 'msg'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      durationMs,
    });
  }, []);

  useEffect(() => {
    if (!undoToast) return;
    const durationMs = undoToast.durationMs ?? 4000;
    const timer = window.setTimeout(() => {
      setUndoToast((curr) => (curr?.id === undoToast.id ? null : curr));
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [undoToast?.id, undoToast?.durationMs]);

  const refreshProgress = useCallback(async () => {
    if (typeof window !== 'undefined' && window.location.pathname === '/login') {
      setProgressLoaded(true);
      return;
    }
    try {
      const res = await fetch('/api/progress', { cache: 'no-store' });
      if (!res.ok) {
        setProgressLoaded(true);
        return;
      }
      const data = (await res.json()) as ProgressApiResponse;
      if (data.ok) {
        setProgressData(data);
      }
    } catch {
      // Offline mode: keep cached progress.
    } finally {
      setProgressLoaded(true);
    }
  }, []);

  const refreshServerState = useCallback(async () => {
    if (typeof window !== 'undefined' && window.location.pathname === '/login') {
      setAuthLoaded(true);
      setProgressLoaded(true);
      return;
    }
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (!res.ok) {
        setAuthLoaded(true);
        return;
      }
      const data = (await res.json()) as {
        ok: boolean;
        user?: AuthUser;
        authSource?: 'd1' | 'env';
        allowedModules?: PermissionModuleKey[];
        pendingAiCount?: number;
        settings?: {
          values?: Record<string, unknown>;
          meta?: Record<string, ResolvedSettingMeta>;
        };
        timeWindows?: TimeWindow[];
      };
      if (data.ok && data.user) {
        const mergedUser: AuthUser = {
          ...data.user,
          authSource: data.authSource ?? data.user.authSource ?? 'env',
        };
        setAuthUser(mergedUser);
        if (Array.isArray(data.allowedModules)) {
          setAllowedModules(data.allowedModules);
        } else {
          setAllowedModules([...DEFAULT_ALLOWED_MODULES]);
        }
        saveKnownProfile({
          username: mergedUser.username,
          displayName: mergedUser.displayName,
          role: mergedUser.role,
        });
        setPendingAiCount(data.pendingAiCount ?? 0);
        if (data.settings?.values) {
          setSettingsValues((prev) => ({ ...prev, ...data.settings!.values }));
        }
        if (data.settings?.meta) {
          setSettingsMeta(data.settings.meta);
        }
        if (Array.isArray(data.timeWindows) && data.timeWindows.length > 0) {
          setTimeWindows(data.timeWindows);
        }
        if (data.user.role === 'full_user') {
          void refreshProgress();
        } else {
          setProgressLoaded(true);
        }
      }
    } catch {
      // Offline mode: keep existing state.
    } finally {
      setAuthLoaded(true);
    }
  }, [refreshProgress]);

  useEffect(() => {
    void refreshServerState();
  }, [refreshServerState]);

  useEffect(() => {
    const unsubscribe = subscribeQueueCount((count) => setPendingOfflineCount(count));
    const handleOnline = () => {
      void flushCheckinQueue().then((res) => {
        if (res.flushed > 0) {
          notifyDataChanged();
          void refreshProgress();
        }
      });
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void flushCheckinQueue().then((res) => {
          if (res.flushed > 0) {
            notifyDataChanged();
            void refreshProgress();
          }
        });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    void flushCheckinQueue().then((res) => {
      if (res.flushed > 0) {
        notifyDataChanged();
        void refreshProgress();
      }
    });

    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [notifyDataChanged, refreshProgress]);

  const flushOfflineNow = useCallback(async () => {
    const res = await flushCheckinQueue();
    if (res.flushed > 0) {
      notifyDataChanged();
      await refreshProgress();
    }
  }, [notifyDataChanged, refreshProgress]);

  const saveUserSetting = useCallback(async (key: string, value: unknown) => {
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        values?: Record<string, unknown>;
        meta?: Record<string, ResolvedSettingMeta>;
      };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error ?? 'Erro ao salvar configuração.' };
      }
      if (data.values) setSettingsValues(data.values);
      if (data.meta) setSettingsMeta(data.meta);
      if (key.startsWith('streak.') || key.startsWith('modules.')) {
        void refreshProgress();
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Sem conexão com o servidor.' };
    }
  }, [refreshProgress]);

  const sendCheckin = useCallback(
    async (input: {
      moduleId: ModuleId;
      label: string;
      points: number;
      logicalDate: LogicalDate;
      actionType?: string;
      scope?: 'user' | 'household' | 'global';
      payload?: Record<string, unknown>;
    }) => {
      const result = await sendOrQueueCheckin({
        moduleId: input.moduleId,
        actionType: input.actionType ?? 'quick_checkin',
        scope: input.scope ?? (input.moduleId === 'inara' ? 'household' : 'user'),
        points: input.points,
        label: input.label,
        payload: input.payload ?? { label: input.label },
        logicalDate: input.logicalDate,
      });

      setCompletedModuleTodayMap((prev) => ({
        ...prev,
        [input.moduleId]: result.clientEventId,
      }));
      showUndoToast({
        clientEventId: result.clientEventId,
        label: input.label,
        moduleId: input.moduleId,
        queued: result.queued,
        kind: 'undo',
        durationMs: 4000,
      });
      if (result.synced) {
        notifyDataChanged();
        void refreshProgress();
      }
      return result;
    },
    [notifyDataChanged, refreshProgress, showUndoToast]
  );

  const undoCheckin = useCallback(
    async (clientEventId?: string) => {
      const targetId = clientEventId ?? undoToast?.clientEventId;
      if (!targetId || undoBusy) return false;
      const targetModule = undoToast?.moduleId;

      setUndoBusy(true);
      const removedLocal = removeFromQueue(targetId);

      try {
        const res = await fetch(`/api/events/${encodeURIComponent(targetId)}`, {
          method: 'DELETE',
        });
        const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;

        if (!res.ok || json?.ok === false) {
          if (removedLocal) {
            setUndoToast(null);
            notifyDataChanged();
            void refreshProgress();
            showUndoToast({
              clientEventId: '',
              label: 'Ação desfeita',
              moduleId: targetModule ?? 'academia',
              queued: false,
              kind: 'info',
              durationMs: 2400,
            });
            return true;
          }
          showUndoToast({
            clientEventId: '',
            label: json?.error ?? 'Não foi possível desfazer agora.',
            moduleId: targetModule ?? 'academia',
            queued: false,
            kind: 'error',
            durationMs: 3500,
          });
          return false;
        }

        if (targetModule) {
          setCompletedModuleTodayMap((prev) => {
            const next = { ...prev };
            if (next[targetModule] === targetId) delete next[targetModule];
            return next;
          });
        }
        notifyDataChanged();
        await refreshProgress();
        showUndoToast({
          clientEventId: '',
          label: 'Ação desfeita',
          moduleId: targetModule ?? 'academia',
          queued: false,
          kind: 'info',
          durationMs: 2400,
        });
        return true;
      } catch {
        if (removedLocal) {
          notifyDataChanged();
          showUndoToast({
            clientEventId: '',
            label: 'Ação removida da fila local',
            moduleId: targetModule ?? 'academia',
            queued: false,
            kind: 'info',
            durationMs: 2400,
          });
          return true;
        }
        showUndoToast({
          clientEventId: '',
          label: 'Sem conexão ao desfazer ação.',
          moduleId: targetModule ?? 'academia',
          queued: false,
          kind: 'error',
          durationMs: 3500,
        });
        return false;
      } finally {
        setUndoBusy(false);
      }
    },
    [notifyDataChanged, refreshProgress, showUndoToast, undoBusy, undoToast]
  );

  const dismissUndoToast = useCallback(() => setUndoToast(null), []);

  const markModuleCheckedLocally = useCallback((moduleId: ModuleId, clientEventId: string) => {
    setCompletedModuleTodayMap((prev) => ({ ...prev, [moduleId]: clientEventId }));
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.href = '/login';
    }
  }, []);

  return (
    <SessionContext.Provider
      value={{
        authUser,
        authLoaded,
        allowedModules,
        isModuleAllowed,
        pendingAiCount,
        settingsValues,
        settingsMeta,
        timeWindows,
        pendingOfflineCount,
        undoToast,
        undoBusy,
        completedModuleTodayMap,
        progressData,
        progressLoaded,
        dataVersion,
        refreshServerState,
        refreshProgress,
        notifyDataChanged,
        showUndoToast,
        saveUserSetting,
        setTimeWindowsLocal: setTimeWindows,
        setPendingAiCount,
        flushOfflineNow,
        sendCheckin,
        undoCheckin,
        dismissUndoToast,
        markModuleCheckedLocally,
        logout,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within SessionProvider');
  }
  return ctx;
}
