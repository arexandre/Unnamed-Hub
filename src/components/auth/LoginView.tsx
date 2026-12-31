'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import styles from './LoginView.module.scss';

export function LoginView({ nextPath = '/' }: { nextPath?: string }) {
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), pin: pin.trim() }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        code?: string;
        error?: string;
        redirectTo?: string;
      };

      if (!res.ok || !data.ok) {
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
  }

  return (
    <div className={styles.viewport}>
      <div className={styles.card}>
        <div className={styles.brandBlock}>
          <h1 className={styles.title}>Hub</h1>
          <p className={styles.subtitle}>Acesso privado</p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form} autoComplete="off">
          <Input
            id="login-username"
            label="Usuário"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />

          <Input
            id="login-pin"
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            label="PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            required
          />

          {error ? (
            <p className={styles.errorBox} role="alert">
              {error}
            </p>
          ) : null}

          <Button type="submit" variant="primary" fullWidth disabled={submitting}>
            {submitting ? 'Entrando...' : 'Entrar'}
          </Button>
        </form>

        <p className={styles.footnote}>Sessão persistente por 60 dias neste dispositivo.</p>
      </div>
    </div>
  );
}
