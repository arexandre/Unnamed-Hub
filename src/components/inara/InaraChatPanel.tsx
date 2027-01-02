'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import styles from './InaraWorkspace.module.scss';

interface ChatEntry {
  id: string;
  channel: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

interface PendingAction {
  id: string;
  intent: string;
  summary_text: string;
}

const QUICK_SUGGESTIONS = [
  'O que vence na despensa?',
  'Resumo das tarefas',
  'Quem deve pra quem?',
  'O que tem na lista de compras?',
];

export function InaraChatPanel({
  onNotify,
  onDataChanged,
}: {
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  onDataChanged?: () => void;
}) {
  const [history, setHistory] = useState<ChatEntry[]>([]);
  const [pending, setPending] = useState<PendingAction[]>([]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const loadChat = useCallback(async () => {
    const res = await fetch('/api/inara/chat', { cache: 'no-store' });
    const json = (await res.json()) as {
      ok?: boolean;
      history?: ChatEntry[];
      pendingActions?: PendingAction[];
    };
    if (res.ok && json.ok) {
      setHistory(json.history ?? []);
      setPending(json.pendingActions ?? []);
    }
  }, []);

  useEffect(() => {
    void loadChat();
  }, [loadChat]);

  async function sendPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setMessage('');
    try {
      const res = await fetch('/api/inara/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onNotify(json.error || 'Erro ao conversar com a Inara.', 'err');
      }
      await loadChat();
      onDataChanged?.();
    } finally {
      setSending(false);
    }
  }

  async function resolvePending(id: string, decision: 'approved' | 'rejected') {
    const res = await fetch(`/api/inara/pending/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
    if (res.ok && json.ok) {
      onNotify(json.message || 'Ação atualizada.');
      await loadChat();
      onDataChanged?.();
    } else {
      onNotify(json.error || 'Não foi possível resolver a ação.', 'err');
    }
  }

  return (
    <section className={styles.sectionCard}>
      <h2 className={styles.sectionTitle}>
        <span>
          <MessageSquare size={16} aria-hidden="true" /> Chat Unificado com a Inara
        </span>
        <span className={styles.statHint}>Mesmo motor do Telegram</span>
      </h2>

      <div className={styles.tabBar}>
        {QUICK_SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            className={styles.miniBtn}
            disabled={sending}
            onClick={() => void sendPrompt(s)}
          >
            {s}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 420, overflowY: 'auto' }}>
        {history.length === 0 ? (
          <p className={styles.subtitle}>
            Envie uma mensagem para a Inara — seu histórico do Telegram e da Web aparece aqui.
          </p>
        ) : (
          history.map((h) => (
            <div
              key={h.id}
              className={h.role === 'assistant' ? styles.journalBox : styles.listItem}
              style={{
                alignSelf: h.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '88%',
                whiteSpace: 'pre-wrap',
              }}
            >
              <div>
                <div className={styles.statHint} style={{ marginBottom: 4 }}>
                  {h.role === 'user' ? 'Você' : 'Inara'} · {h.channel}
                </div>
                {h.content}
              </div>
            </div>
          ))
        )}
      </div>

      {pending.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {pending.map((p) => (
            <div key={p.id} className={styles.transferRow}>
              <span>Confirmação pendente: {p.summary_text}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`${styles.miniBtn} ${styles.miniBtnPrimary}`}
                  onClick={() => void resolvePending(p.id, 'approved')}
                >
                  ✅ Confirmar
                </button>
                <button
                  type="button"
                  className={styles.miniBtn}
                  onClick={() => void resolvePending(p.id, 'rejected')}
                >
                  ❌ Cancelar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <form
        className={styles.formRow}
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(message);
        }}
      >
        <input
          className={styles.input}
          style={{ flex: 1 }}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Ex.: Abri o leite hoje, adiciona café na lista..."
          disabled={sending}
        />
        <Button type="submit" size="sm" disabled={sending || !message.trim()}>
          <Send size={14} aria-hidden="true" />
          <span>{sending ? 'Enviando...' : 'Enviar'}</span>
        </Button>
      </form>
    </section>
  );
}
