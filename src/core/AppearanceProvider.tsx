'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { buildGoogleFontsCssUrl } from './appearance/googleFonts';
import {
  APPEARANCE_CACHE_KEY,
  DEFAULT_APPEARANCE,
  normalizeAppearance,
  resolveAppearanceCssVars,
  type UserAppearance,
} from './appearance/presets';
import { useSession } from './SessionProvider';

const GOOGLE_FONTS_LINK_ID = 'hub-google-fonts';

function applyAppearanceToDom(appearance: UserAppearance) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const vars = resolveAppearanceCssVars(appearance);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }

  const fontUrl = buildGoogleFontsCssUrl(appearance.displayFont, appearance.bodyFont);
  let linkEl = document.getElementById(GOOGLE_FONTS_LINK_ID) as HTMLLinkElement | null;

  if (!fontUrl) {
    if (linkEl) linkEl.remove();
    return;
  }

  if (!linkEl) {
    linkEl = document.createElement('link');
    linkEl.id = GOOGLE_FONTS_LINK_ID;
    linkEl.rel = 'stylesheet';
    document.head.appendChild(linkEl);
  }
  if (linkEl.href !== fontUrl) {
    linkEl.href = fontUrl;
  }
}

function readCachedAppearance(): UserAppearance | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(APPEARANCE_CACHE_KEY);
    if (!raw) return null;
    return normalizeAppearance(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeCachedAppearance(appearance: UserAppearance) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APPEARANCE_CACHE_KEY, JSON.stringify(appearance));
  } catch {
    // Ignore storage quota errors.
  }
}

interface AppearanceContextValue {
  appearance: UserAppearance;
  effectiveAppearance: UserAppearance;
  loaded: boolean;
  previewAppearance: (draft: UserAppearance) => void;
  clearPreview: () => void;
  saveAppearance: (next: UserAppearance) => Promise<{ ok: boolean; error?: string }>;
  resetToDefaults: () => Promise<{ ok: boolean; error?: string }>;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const { authUser } = useSession();
  const [appearance, setAppearance] = useState<UserAppearance>(DEFAULT_APPEARANCE);
  const [previewDraft, setPreviewDraft] = useState<UserAppearance | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Immediately hydrate cached appearance on mount to prevent theme flash.
  useEffect(() => {
    const cached = readCachedAppearance();
    const initial = cached ?? DEFAULT_APPEARANCE;
    setAppearance(initial);
    applyAppearanceToDom(initial);
  }, []);

  // Apply preview or saved appearance whenever either changes.
  useEffect(() => {
    applyAppearanceToDom(previewDraft ?? appearance);
  }, [appearance, previewDraft]);

  // Fetch per-user appearance from D1. Starts on mount in parallel with /api/auth/me
  // (no cascade). Re-fetches only if the authenticated user changes afterwards.
  const requestSeqRef = useRef(0);
  const prevUserIdRef = useRef<string | null>(null);

  const loadAppearance = useCallback(() => {
    const seq = ++requestSeqRef.current;
    fetch('/api/appearance', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; appearance?: UserAppearance } | null) => {
        if (seq !== requestSeqRef.current) return;
        if (data?.ok && data.appearance) {
          const normalized = normalizeAppearance(data.appearance);
          setAppearance(normalized);
          writeCachedAppearance(normalized);
          applyAppearanceToDom(normalized);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (seq === requestSeqRef.current) setLoaded(true);
      });
  }, []);

  useEffect(() => {
    if (window.location.pathname === '/login') {
      setLoaded(true);
      return;
    }
    loadAppearance();
  }, [loadAppearance]);

  useEffect(() => {
    const userId = authUser?.id ?? null;
    const prev = prevUserIdRef.current;
    prevUserIdRef.current = userId;
    if (userId && prev && prev !== userId) loadAppearance();
  }, [authUser?.id, loadAppearance]);

  const previewAppearance = useCallback((draft: UserAppearance) => {
    setPreviewDraft(normalizeAppearance(draft));
  }, []);

  const clearPreview = useCallback(() => {
    setPreviewDraft(null);
  }, []);

  const saveAppearance = useCallback(async (next: UserAppearance) => {
    const normalized = normalizeAppearance(next);
    try {
      const res = await fetch('/api/appearance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalized),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        appearance?: UserAppearance;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error ?? 'Erro ao salvar aparência.' };
      }
      const saved = json.appearance ? normalizeAppearance(json.appearance) : normalized;
      setAppearance(saved);
      setPreviewDraft(null);
      writeCachedAppearance(saved);
      applyAppearanceToDom(saved);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Sem conexão com o servidor.' };
    }
  }, []);

  const resetToDefaults = useCallback(async () => {
    return saveAppearance(DEFAULT_APPEARANCE);
  }, [saveAppearance]);

  return (
    <AppearanceContext.Provider
      value={{
        appearance,
        effectiveAppearance: previewDraft ?? appearance,
        loaded,
        previewAppearance,
        clearPreview,
        saveAppearance,
        resetToDefaults,
      }}
    >
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) {
    throw new Error('useAppearance must be used within AppearanceProvider');
  }
  return ctx;
}
