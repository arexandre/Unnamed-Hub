'use client';

import React, { useState } from 'react';
import { useHub } from '@/core/HubProvider';
import { formatShortDate, formatTimePtBr } from '@/core/time';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Layers.module.scss';

export function LayersView() {
  const { state, logicalToday, streak, simulateLayersLesson } = useHub();
  const [feedback, setFeedback] = useState('');

  const weight = state.settings.moduleWeights.layers;
  const ptsToday = streak.todayByModule.layers;

  function handleSimulate() {
    simulateLayersLesson('Aula concluída (simulada)', 30);
    setFeedback(
      `Evento HabitEvent emitido para o motor do Hub (+${weight} pts, limitado ao teto diário).`
    );
    window.setTimeout(() => setFeedback(''), 3500);
  }

  return (
    <ModuleGuard moduleId="layers">
      <PageHeader
        title="Layers"
        subtitle="Ponte externa simulada"
        backHref="/"
      />

      <div className={styles.page}>
        <Card>
          <div className={styles.sectionCard}>
            <div className={styles.statusLine}>
              <span className={styles.badge}>Integração externa prevista</span>
              <span className={styles.rowMeta}>Cloudflare</span>
            </div>

            <p className={styles.bodyText}>
              Esta página representa o app de estudos Layers já hospedado na Cloudflare. Nenhuma
              chamada de rede é feita neste protótipo; o botão abaixo apenas valida o contrato de
              evento entre um módulo externo e o motor do Hub.
            </p>

            <div className={styles.statusLine}>
              <span className={styles.rowMeta}>Pontos sincronizados hoje</span>
              <span className={styles.kpiValue}>
                {ptsToday}/{weight} pts
              </span>
            </div>

            {feedback ? <p className={styles.feedback}>{feedback}</p> : null}

            <Button variant="primary" fullWidth onClick={handleSimulate}>
              Simular aula concluída
            </Button>
          </div>
        </Card>

        <Card subtle compact>
          <div className={styles.sectionCard}>
            <SectionHeader title="Contrato de evento previsto" />
            <pre className={styles.contractBox}>
{`{
  "moduleId": "layers",
  "logicalDate": "${logicalToday}",
  "points": ${weight},
  "label": "Aula concluída (simulada)"
}`}
            </pre>
          </div>
        </Card>

        <SectionHeader title="Eventos simulados recentes" />
        {state.layersLogs.length === 0 ? (
          <EmptyState
            title="Nenhum evento ainda"
            description="Toque no botão acima para emitir um evento de estudo no Hub."
          />
        ) : (
          <div className={styles.list}>
            {state.layersLogs.map((log) => (
              <div key={log.id} className={styles.row}>
                <span className={styles.rowTitle}>{log.title}</span>
                <span className={styles.rowMeta}>
                  {log.logicalDate === logicalToday ? 'Hoje' : formatShortDate(log.logicalDate)} ·{' '}
                  {log.durationMinutes} min · {formatTimePtBr(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModuleGuard>
  );
}
