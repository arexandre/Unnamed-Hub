'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { HUB_MODULE_MAP, isRegisteredModuleKey } from '@/core/modules/registry';
import { useSession } from '@/core/SessionProvider';
import { formatTimePtBr } from '@/core/time';
import type { ModuleId } from '@/core/types';
import { SectionHeader } from './SectionHeader';
import styles from './RecentUndoSection.module.scss';

interface TodayEventItem {
  id: string;
  clientEventId: string;
  userId: string;
  moduleId: ModuleId;
  actionType: string;
  points: number;
  payload: Record<string, unknown>;
  logicalDate: string;
  createdAt: string;
}

export interface RecentUndoSectionProps {
  title?: string;
  maxCollapsed?: number;
}

export function RecentUndoSection({
  title = 'Ações de hoje',
  maxCollapsed = 5,
}: RecentUndoSectionProps) {
  const { logicalToday } = useHub();
  const { authUser, dataVersion, progressData, undoCheckin, undoBusy } = useSession();
  const [events, setEvents] = useState<TodayEventItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const activeDate = progressData?.logicalToday ?? logicalToday;

  const loadEvents = useCallback(async () => {
    if (!authUser || authUser.role === 'admin') {
      setLoaded(true);
      return;
    }
    try {
      const res = await fetch(`/api/events?date=${encodeURIComponent(activeDate)}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        setLoaded(true);
        return;
      }
      const data = (await res.json()) as { ok?: boolean; events?: TodayEventItem[] };
      if (data.ok && Array.isArray(data.events)) {
        setEvents(data.events.filter((ev) => ev.userId === authUser.id));
      }
    } catch {
      // Keep last known list offline.
    } finally {
      setLoaded(true);
    }
  }, [activeDate, authUser]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents, dataVersion]);

  async function handleUndo(ev: TodayEventItem) {
    if (busyId || undoBusy) return;
    const undoKey = ev.clientEventId || ev.id;
    setBusyId(undoKey);
    try {
      const ok = await undoCheckin(undoKey);
      if (ok) {
        setEvents((prev) => prev.filter((item) => item.id !== ev.id));
      }
    } finally {
      setBusyId(null);
    }
  }

  if (!authUser || authUser.role === 'admin') return null;

  const visibleEvents = expanded ? events : events.slice(0, maxCollapsed);
  const hasMore = events.length > maxCollapsed;

  return (
    <section className={styles.section} aria-label={title}>
      <SectionHeader
        title={title}
        action={events.length > 0 ? `${events.length} registro(s)` : undefined}
      />

      {!loaded ? (
        <p className={styles.empty}>Carregando registros...</p>
      ) : events.length === 0 ? (
        <div className={styles.card}>
          <p className={styles.empty}>Nenhuma ação registrada hoje ainda.</p>
        </div>
      ) : (
        <div className={styles.card}>
          <ul className={styles.list}>
            {visibleEvents.map((ev) => {
              const modMeta = isRegisteredModuleKey(ev.moduleId)
                ? HUB_MODULE_MAP[ev.moduleId]
                : null;
              const modLabel = modMeta?.shortLabel ?? modMeta?.label ?? ev.moduleId;
              const rawLabel =
                typeof ev.payload?.label === 'string' && ev.payload.label.trim()
                  ? ev.payload.label.trim()
                  : modLabel;
              const undoKey = ev.clientEventId || ev.id;
              const isBusy = busyId === undoKey;

              return (
                <li key={ev.id} className={styles.row}>
                  <div className={styles.info}>
                    <span className={styles.time}>{formatTimePtBr(ev.createdAt)}</span>
                    <span
                      className={styles.modBadge}
                      data-module-accent={modMeta?.accentToken ?? 'calendario'}
                    >
                      {modLabel}
                    </span>
                    <span className={styles.label}>{rawLabel}</span>
                  </div>
                  <button
                    type="button"
                    className={styles.undoBtn}
                    disabled={isBusy || undoBusy}
                    onClick={() => void handleUndo(ev)}
                    aria-label={`Desfazer ${rawLabel}`}
                  >
                    <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
                    <span>{isBusy ? 'Desfazendo...' : 'Desfazer'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {hasMore ? (
            <button
              type="button"
              className={styles.expandBtn}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? 'Mostrar menos' : `Ver todos (${events.length})`}
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}
