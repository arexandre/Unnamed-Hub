'use client';

import React, { useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { formatShortDate } from '@/core/time';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Settings.module.scss';

export function SettingsDadosView() {
  const {
    state,
    logicalToday,
    streak,
    lastSimFeedback,
    closeCurrentDay,
    advanceLogicalDay,
    resetSimulatedDate,
    resetAllSeed,
  } = useHub();

  const [exportMsg, setExportMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  async function handleExportJson() {
    setExportMsg('');
    try {
      const res = await fetch('/api/export', { cache: 'no-store' });
      if (!res.ok) {
        setExportMsg('Não foi possível exportar seus dados agora.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hub-export-${logicalToday}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportMsg('Download JSON concluído.');
    } catch {
      setExportMsg('Sem conexão com o servidor para exportar.');
    }
  }

  async function handleExportMarkdownBundle() {
    setExportMsg('');
    try {
      const res = await fetch('/api/ai/memory', { cache: 'no-store' });
      if (!res.ok) {
        setExportMsg('Não foi possível baixar os arquivos .md.');
        return;
      }
      const data = (await res.json()) as {
        docs?: Array<{ sectorKey: string; title: string; toneOverride: string; contentMd: string }>;
      };
      const docs = data.docs ?? [];
      const combined = docs
        .map(
          (doc) =>
            `<!-- ${doc.sectorKey}.md | tom: ${doc.toneOverride} -->\n${doc.contentMd.trim()}\n`
        )
        .join('\n---\n\n');
      const blob = new Blob([combined], { type: 'text/markdown; charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hub-ia-memoria-${logicalToday}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportMsg('Arquivo consolidado de memória (.md) baixado.');
    } catch {
      setExportMsg('Sem conexão com o servidor para baixar memória .md.');
    }
  }

  const simToneClass =
    lastSimFeedback?.tone === 'ok'
      ? styles.toneOk
      : lastSimFeedback?.tone === 'shield'
      ? styles.toneShield
      : lastSimFeedback?.tone === 'alert'
      ? styles.toneAlert
      : '';

  return (
    <>
      <PageHeader
        title="Dados e Simulação"
        subtitle="Exportação JSON / .md e simulador"
        backHref="/ajustes"
      />
      <div className={styles.page}>
        <SectionHeader title="Exportar meus dados" />
        <Card>
          <div className={styles.sectionCard}>
            <p className={styles.rowDesc}>
              Baixe todos os registros salvos na sua conta (configurações, horários, check-ins,
              agenda, sugestões e documentos Markdown da IA).
            </p>
            <Button variant="primary" fullWidth onClick={() => void handleExportJson()}>
              <Download size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Exportar meus dados (JSON)</span>
            </Button>
            <Button variant="secondary" fullWidth onClick={() => void handleExportMarkdownBundle()}>
              <Download size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Baixar memória da IA (.md)</span>
            </Button>
            {exportMsg ? <p className={`${styles.feedback} ${styles.toneOk}`}>{exportMsg}</p> : null}
          </div>
        </Card>

        <SectionHeader title="Simulador de data lógica (protótipo local)" />
        <Card>
          <div className={styles.sectionCard}>
            <div className={styles.kvGrid}>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Dia lógico</span>
                <span className={styles.kvValue}>
                  {formatShortDate(logicalToday)}{' '}
                  {state.settings.simulatedDayOffset !== 0
                    ? `(+${state.settings.simulatedDayOffset}d)`
                    : '(real)'}
                </span>
              </div>
              <div className={styles.kvBox}>
                <span className={styles.kvLabel}>Streak / Escudos</span>
                <span className={styles.kvValue}>
                  {streak.currentStreak}d · {streak.shields}/{streak.maxShields}
                </span>
              </div>
            </div>

            {lastSimFeedback ? (
              <p className={`${styles.feedback} ${simToneClass}`}>{lastSimFeedback.message}</p>
            ) : null}

            <div className={styles.btnGrid}>
              <Button variant="primary" size="sm" onClick={closeCurrentDay}>
                Fechar dia
              </Button>
              <Button size="sm" onClick={() => advanceLogicalDay(1)}>
                Avançar +1 dia
              </Button>
            </div>

            {state.settings.simulatedDayOffset !== 0 ? (
              <Button variant="ghost" size="sm" fullWidth onClick={resetSimulatedDate}>
                Voltar para hoje real
              </Button>
            ) : null}

            {!confirmReset ? (
              <Button
                variant="danger"
                size="sm"
                fullWidth
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Restaurar demonstração local</span>
              </Button>
            ) : (
              <div className={styles.confirmBox}>
                <p className={styles.confirmText}>
                  Restaura os dados de demonstração locais (não apaga registros salvos na sua
                  conta). Confirmar?
                </p>
                <div className={styles.btnGrid}>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      resetAllSeed();
                      setConfirmReset(false);
                    }}
                  >
                    Confirmar
                  </Button>
                  <Button size="sm" onClick={() => setConfirmReset(false)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
