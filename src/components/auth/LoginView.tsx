'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Trash2 } from 'lucide-react';
import {
  forgetKnownProfile,
  getProfileInitials,
  getRoleLabel,
  loadKnownProfiles,
  saveKnownProfile,
  type KnownProfile,
} from '@/core/auth/localProfiles';
import type { AuthRole } from '@/core/auth/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import styles from './LoginView.module.scss';

type LoginMode = 'profiles' | 'pin' | 'other';

export function LoginView({ nextPath = '/' }: { nextPath?: string }) {
  const [mounted, setMounted] = useState(false);
  const [isTouchOrMobile, setIsTouchOrMobile] = useState(false);
  const [profiles, setProfiles] = useState<KnownProfile[]>([]);
  const [mode, setMode] = useState<LoginMode>('other');
  const [selectedProfile, setSelectedProfile] = useState<KnownProfile | null>(null);

  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [useTouchKeypadInOther, setUseTouchKeypadInOther] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const saved = loadKnownProfiles();
    setProfiles(saved);
    if (saved.length > 0) {
      setMode('profiles');
    } else {
      setMode('other');
    }
    setMounted(true);

    const mq = window.matchMedia('(max-width: 767px), (pointer: coarse)');
    const sync = () => setIsTouchOrMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const submitCredentials = useCallback(
    async (targetUsername: string, targetPin: string) => {
      const cleanUser = targetUsername.trim().toLowerCase();
      const cleanPin = targetPin.trim();
      if (!cleanUser) {
        setError('Informe o usuário.');
        return;
      }
      if (!cleanPin || !/^\d+$/.test(cleanPin)) {
        setError('Informe um PIN numérico.');
        return;
      }

      setError('');
      setSubmitting(true);

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: cleanUser, pin: cleanPin }),
        });

        const data = (await res.json()) as {
          ok: boolean;
          code?: string;
          error?: string;
          redirectTo?: string;
          user?: {
            id: string;
            username: string;
            displayName: string;
            role: AuthRole;
            inHousehold: boolean;
          };
        };

        if (!res.ok || !data.ok || !data.user) {
          const baseError = data.error ?? 'Não foi possível entrar.';
          const errorText =
            res.status === 503 || data.code
              ? data.code
                ? `${baseError} [${data.code}]`
                : baseError
              : baseError;
          setError(errorText);
          setPin('');
          return;
        }

        // Persist known profile strictly in this browser's localStorage after successful auth.
        saveKnownProfile({
          username: data.user.username,
          displayName: data.user.displayName,
          role: data.user.role,
        });

        const safeNext =
          data.redirectTo === '/inara/morador'
            ? '/inara/morador'
            : nextPath.startsWith('/') && !nextPath.startsWith('//')
            ? nextPath
            : '/';
        window.location.href = safeNext;
      } catch {
        setError('Falha de conexão. Tente novamente.');
      } finally {
        setSubmitting(false);
      }
    },
    [nextPath]
  );

  // Support physical keyboard input when in State B on touch-capable tablets/laptops.
  useEffect(() => {
    if (mode !== 'pin' || !isTouchOrMobile || !selectedProfile) return;
    const handleKey = (e: KeyboardEvent) => {
      if (submitting) return;
      if (/^\d$/.test(e.key)) {
        setPin((prev) => `${prev}${e.key}`);
        setError('');
      } else if (e.key === 'Backspace') {
        setPin((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter' && pin.length > 0) {
        e.preventDefault();
        void submitCredentials(selectedProfile.username, pin);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mode, isTouchOrMobile, selectedProfile, pin, submitting, submitCredentials]);

  function handleSelectProfile(profile: KnownProfile) {
    setSelectedProfile(profile);
    setPin('');
    setError('');
    setMode('pin');
  }

  function handleForgetProfile(targetUsername: string) {
    const nextList = forgetKnownProfile(targetUsername);
    setProfiles(nextList);
    if (selectedProfile?.username === targetUsername) {
      setSelectedProfile(null);
      setPin('');
    }
    if (nextList.length === 0) {
      setMode('other');
    }
  }

  function handleEnterOther() {
    setSelectedProfile(null);
    setUsername('');
    setPin('');
    setError('');
    setUseTouchKeypadInOther(false);
    setMode('other');
  }

  function appendDigit(digit: string) {
    if (submitting) return;
    setError('');
    setPin((prev) => `${prev}${digit}`);
  }

  function removeLastDigit() {
    if (submitting) return;
    setPin((prev) => prev.slice(0, -1));
  }

  function clearPin() {
    if (submitting) return;
    setPin('');
    setError('');
  }

  function renderTouchKeypad(onSubmit: () => void) {
    const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    return (
      <>
        <div className={styles.keypad} role="group" aria-label="Teclado numérico">
          {digits.map((digit) => (
            <button
              key={digit}
              type="button"
              className={styles.keyBtn}
              disabled={submitting}
              onClick={() => appendDigit(digit)}
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            className={`${styles.keyBtn} ${styles.keyBtnMuted}`}
            disabled={submitting || pin.length === 0}
            onClick={clearPin}
          >
            Limpar
          </button>
          <button
            type="button"
            className={styles.keyBtn}
            disabled={submitting}
            onClick={() => appendDigit('0')}
          >
            0
          </button>
          <button
            type="button"
            className={`${styles.keyBtn} ${styles.keyBtnMuted}`}
            disabled={submitting || pin.length === 0}
            onClick={removeLastDigit}
            aria-label="Apagar último dígito"
          >
            <Delete size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <Button
          type="button"
          variant="primary"
          fullWidth
          className={styles.submitTouch}
          disabled={submitting || pin.length === 0}
          onClick={onSubmit}
        >
          {submitting ? 'Entrando...' : 'Entrar'}
        </Button>
      </>
    );
  }

  return (
    <div className={styles.viewport}>
      <div className={`${styles.card} ${mode === 'profiles' && profiles.length > 1 ? styles.cardWide : ''}`}>
        <div className={styles.brandRow}>
          <span className={styles.brandMark} aria-hidden="true">
            H
          </span>
          <div className={styles.brandBlock}>
            <h1 className={styles.title}>Hub</h1>
            <p className={styles.subtitle}>Acesso privado</p>
          </div>
        </div>

        {!mounted ? (
          <p className={styles.subtitle}>Carregando...</p>
        ) : mode === 'profiles' && profiles.length > 0 ? (
          <>
            <div
              className={`${styles.profilesGrid} ${
                profiles.length > 1 ? styles.profilesGridMulti : ''
              }`}
            >
              {profiles.map((profile) => {
                const isAdmin = profile.role === 'admin';
                return (
                  <div key={profile.username} className={styles.profileCard}>
                    <button
                      type="button"
                      className={styles.profileSelectBtn}
                      onClick={() => handleSelectProfile(profile)}
                    >
                      <span className={`${styles.avatar} ${isAdmin ? styles.avatarAdmin : ''}`}>
                        {getProfileInitials(profile.displayName, profile.username)}
                      </span>
                      <span className={styles.profileName}>{profile.displayName}</span>
                      <span className={styles.profileMeta}>
                        @{profile.username} · {getRoleLabel(profile.role)}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={styles.forgetBtn}
                      onClick={() => handleForgetProfile(profile.username)}
                    >
                      <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
                      <span>Esquecer neste dispositivo</span>
                    </button>
                  </div>
                );
              })}
            </div>

            <button type="button" className={styles.secondaryAction} onClick={handleEnterOther}>
              Entrar com outra conta
            </button>
          </>
        ) : mode === 'pin' && selectedProfile ? (
          <div className={styles.form}>
            <div className={styles.selectedHeader}>
              <span
                className={`${styles.avatar} ${styles.avatarLarge} ${
                  selectedProfile.role === 'admin' ? styles.avatarAdmin : ''
                }`}
              >
                {getProfileInitials(selectedProfile.displayName, selectedProfile.username)}
              </span>
              <span className={styles.profileName}>{selectedProfile.displayName}</span>
              <span className={styles.profileMeta}>{getRoleLabel(selectedProfile.role)}</span>
              <button
                type="button"
                className={styles.switchLink}
                onClick={() => {
                  setPin('');
                  setError('');
                  setMode('profiles');
                }}
              >
                Trocar conta
              </button>
            </div>

            <div className={styles.pinDisplay} aria-live="polite" aria-label="Dígitos do PIN">
              {pin.length === 0 ? (
                <span className={styles.pinPlaceholder}>Digite seu PIN</span>
              ) : (
                Array.from({ length: pin.length }).map((_, idx) => (
                  <span key={idx} className={styles.pinDot} aria-hidden="true" />
                ))
              )}
            </div>
            {pin.length > 0 ? (
              <span className={styles.pinCount}>{pin.length} dígito(s)</span>
            ) : null}

            {error ? (
              <p className={styles.errorBox} role="alert">
                {error}
              </p>
            ) : null}

            {isTouchOrMobile ? (
              renderTouchKeypad(() => void submitCredentials(selectedProfile.username, pin))
            ) : (
              <form
                className={styles.form}
                autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitCredentials(selectedProfile.username, pin);
                }}
              >
                <Input
                  id="login-pin-desktop"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  label="PIN"
                  autoFocus
                  value={pin}
                  onChange={(e) => {
                    setError('');
                    setPin(e.target.value.replace(/\D/g, ''));
                  }}
                  required
                />
                <Button type="submit" variant="primary" fullWidth disabled={submitting}>
                  {submitting ? 'Entrando...' : 'Entrar'}
                </Button>
              </form>
            )}
          </div>
        ) : (
          <form
            className={styles.form}
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              void submitCredentials(username, pin);
            }}
          >
            <Input
              id="login-username"
              label="Usuário"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />

            {isTouchOrMobile && useTouchKeypadInOther ? (
              <>
                <div className={styles.pinDisplay} aria-live="polite">
                  {pin.length === 0 ? (
                    <span className={styles.pinPlaceholder}>Digite seu PIN</span>
                  ) : (
                    Array.from({ length: pin.length }).map((_, idx) => (
                      <span key={idx} className={styles.pinDot} aria-hidden="true" />
                    ))
                  )}
                </div>
                <button
                  type="button"
                  className={styles.keypadToggleBtn}
                  onClick={() => setUseTouchKeypadInOther(false)}
                >
                  Usar teclado do aparelho
                </button>
                {error ? (
                  <p className={styles.errorBox} role="alert">
                    {error}
                  </p>
                ) : null}
                {renderTouchKeypad(() => void submitCredentials(username, pin))}
              </>
            ) : (
              <>
                <Input
                  id="login-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  label="PIN"
                  value={pin}
                  onChange={(e) => {
                    setError('');
                    setPin(e.target.value.replace(/\D/g, ''));
                  }}
                  required
                />
                {isTouchOrMobile ? (
                  <button
                    type="button"
                    className={styles.keypadToggleBtn}
                    onClick={() => setUseTouchKeypadInOther(true)}
                  >
                    Usar teclado numérico na tela
                  </button>
                ) : null}
                {error ? (
                  <p className={styles.errorBox} role="alert">
                    {error}
                  </p>
                ) : null}
                <Button type="submit" variant="primary" fullWidth disabled={submitting}>
                  {submitting ? 'Entrando...' : 'Entrar'}
                </Button>
              </>
            )}

            {profiles.length > 0 ? (
              <button
                type="button"
                className={styles.secondaryAction}
                onClick={() => {
                  setError('');
                  setPin('');
                  setMode('profiles');
                }}
              >
                Voltar para perfis salvos
              </button>
            ) : null}
          </form>
        )}

        <p className={styles.footnote}>Sessão persistente por 60 dias neste dispositivo.</p>
      </div>
    </div>
  );
}
