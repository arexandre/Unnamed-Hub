'use client';

import React, { useEffect, useState } from 'react';
import type {
  AvencaAssessment,
  AvencaContextEntry,
  AvencaMedication,
  AvencaProfileState,
  AvencaSolarInfo,
} from '@/core/avenca/types';
import { BiologyTab } from './BiologyTab';
import { ContextTravelTab } from './ContextTravelTab';
import { TimelineAiTab } from './TimelineAiTab';
import styles from '../Avenca.module.scss';

export interface ProfilePanelProps {
  profile: AvencaProfileState;
  solar?: AvencaSolarInfo | null;
  medications: AvencaMedication[];
  contextEntries: AvencaContextEntry[];
  assessments: AvencaAssessment[];
  logicalToday: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

type ProfileTabKey = 'biologia' | 'contexto' | 'timeline';

export function ProfilePanel({
  profile,
  solar,
  medications,
  contextEntries,
  assessments,
  logicalToday,
  onRefresh,
  onNotify,
}: ProfilePanelProps) {
  const [tab, setTab] = useState<ProfileTabKey>('biologia');
  const [openForm, setOpenForm] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const requestedForm = params.get('openForm');
    const requestedTab = params.get('tab');
    if (requestedForm) {
      setTab('timeline');
      setOpenForm(requestedForm);
    } else if (
      requestedTab === 'contexto' ||
      requestedTab === 'timeline' ||
      requestedTab === 'biologia'
    ) {
      setTab(requestedTab);
    }
  }, []);

  return (
    <div className={styles.sheetStack}>
      <div className={styles.tabs3} role="tablist" aria-label="Abas do Perfil Avenca">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'biologia'}
          className={`${styles.segBtn} ${tab === 'biologia' ? styles.segActive : ''}`}
          onClick={() => setTab('biologia')}
        >
          Meu Perfil
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'contexto'}
          className={`${styles.segBtn} ${tab === 'contexto' ? styles.segActive : ''}`}
          onClick={() => setTab('contexto')}
        >
          Ambiente &amp; Rotina
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'timeline'}
          className={`${styles.segBtn} ${tab === 'timeline' ? styles.segActive : ''}`}
          onClick={() => setTab('timeline')}
        >
          Acompanhamento
        </button>
      </div>

      {tab === 'biologia' ? (
        <BiologyTab
          profile={profile}
          medications={medications}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      ) : null}

      {tab === 'contexto' ? (
        <ContextTravelTab
          profile={profile}
          solar={solar}
          contextEntries={contextEntries}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      ) : null}

      {tab === 'timeline' ? (
        <TimelineAiTab
          profile={profile}
          assessments={assessments}
          logicalToday={logicalToday}
          initialOpenForm={openForm}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      ) : null}
    </div>
  );
}
