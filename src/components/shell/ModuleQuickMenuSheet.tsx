'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import type {
  HubModuleKey,
  HubModuleQuickAction,
  HubModuleRegistryEntry,
} from '@/core/modules/registry';
import type { ModuleId } from '@/core/types';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { ModuleSubIcon } from './moduleIcons';
import styles from './AppShell.module.scss';

function toUndoModuleId(key: HubModuleKey): ModuleId | null {
  if (key === 'metas' || key === 'calendario') return null;
  return key;
}

export interface ModuleQuickMenuSheetProps {
  module: HubModuleRegistryEntry | null;
  onClose: () => void;
}

export function ModuleQuickMenuSheet({ module, onClose }: ModuleQuickMenuSheetProps) {
  const router = useRouter();
  const { notifyDataChanged, refreshProgress, showUndoToast } = useSession();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  function handleClose() {
    setFeedback('');
    setErrorMsg('');
    onClose();
  }

  async function handleAction(action: HubModuleQuickAction) {
    if (!module || busyId) return;
    setErrorMsg('');
    setFeedback('');

    if (
      action.kind === 'navigate' ||
      action.kind === 'open_player' ||
      action.kind === 'open_modal'
    ) {
      handleClose();
      router.push(action.target);
      return;
    }

    setBusyId(action.id);
    try {
      const res = await fetch(action.target, {
        method: action.method ?? 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action.payload ?? {}),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        eventId?: string;
        clientEventId?: string;
        deduplicated?: boolean;
        limitReached?: boolean;
        spfCountToday?: number;
        pointsAwarded?: number;
      };

      if (!res.ok || !json.ok) {
        setErrorMsg(json.error ?? 'Não foi possível concluir o atalho.');
        return;
      }

      const undoModuleId = toUndoModuleId(module.key);
      if (undoModuleId && (json.clientEventId || json.eventId)) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: json.deduplicated
            ? `${module.label}: já registrado neste turno`
            : `${module.label}: rotina concluída`,
          moduleId: undoModuleId,
          queued: false,
        });
      }

      notifyDataChanged();
      void refreshProgress();

      if (json.limitReached) {
        setFeedback('Meta diária já atingida hoje.');
        return;
      }
      if (json.deduplicated) {
        setFeedback('Já registrado neste turno hoje.');
        return;
      }
      if (typeof json.pointsAwarded === 'number' && typeof json.spfCountToday === 'number') {
        setFeedback(`Registrado (${json.spfCountToday}/3 · +${json.pointsAwarded} pts)!`);
        window.setTimeout(() => handleClose(), 900);
        return;
      }
      handleClose();
    } catch {
      setErrorMsg('Sem conexão ao executar atalho.');
    } finally {
      setBusyId(null);
    }
  }

  const actions = module?.quickActions ?? [];

  return (
    <Sheet
      open={module !== null}
      onClose={handleClose}
      title={module ? `${module.label} · Atalhos` : 'Atalhos do módulo'}
    >
      {module ? (
        <div className={styles.quickForm}>
          {errorMsg ? <p className={styles.quickError}>{errorMsg}</p> : null}
          {feedback ? (
            <p className={styles.quickStatusOk} role="status">
              {feedback}
            </p>
          ) : null}

          {actions.length > 0 ? (
            <div className={styles.quickList}>
              {actions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  className={styles.quickRow}
                  disabled={busyId !== null}
                  onClick={() => void handleAction(action)}
                >
                  <span className={styles.quickLeft}>
                    <span className={styles.quickIconBox}>
                      <ModuleSubIcon iconKey={action.iconKey} size={17} />
                    </span>
                    <span className={styles.quickCopyCol}>
                      <span className={styles.quickLabel}>{action.label}</span>
                      <span className={styles.quickMeta}>{action.description}</span>
                    </span>
                  </span>
                  <span className={styles.quickMeta}>
                    {busyId === action.id ? '...' : 'Ir'}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className={styles.quickHint}>{module.shortDescription}</p>
          )}

          <Link href={module.route} onClick={handleClose}>
            <Button variant="primary" fullWidth>
              <span>Abrir {module.label} completo</span>
              <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
            </Button>
          </Link>
        </div>
      ) : null}
    </Sheet>
  );
}
