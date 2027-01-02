'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Droplets, Flame, ShieldCheck, Sparkles } from 'lucide-react';
import type { AvencaStatsPeriod, AvencaStatsSummary } from '@/core/avenca/statsEngine';
import type { AvencaVitalityLog } from '@/core/avenca/types';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProductBottle } from './ProductBottle';
import styles from './Avenca.module.scss';

export interface AvencaStatsPanelProps {
  onNotify: (msg: string, tone?: 'ok' | 'alert') => void;
}

const PERIOD_OPTIONS: { key: AvencaStatsPeriod; label: string }[] = [
  { key: 'week', label: 'Semana' },
  { key: 'month', label: 'Mês' },
  { key: 'year', label: 'Ano' },
  { key: 'all', label: 'Todo o Período' },
];

const ACTION_LABELS: Record<AvencaVitalityLog['actionType'], string> = {
  morning_routine: 'Rotina da Manhã',
  night_routine: 'Rotina da Noite',
  unassisted_checkin: 'Check-in Rápido',
  spf_boost: 'Reforço FPS',
  full_day_bonus: 'Bônus Dia Completo',
  daily_mission: 'Missão Diária',
  daily_pulse: 'Pulso do Dia',
};

export function AvencaStatsPanel({ onNotify }: AvencaStatsPanelProps) {
  const [period, setPeriod] = useState<AvencaStatsPeriod>('week');
  const [stats, setStats] = useState<AvencaStatsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(
    async (targetPeriod: AvencaStatsPeriod) => {
      setLoading(true);
      try {
        const res = await fetch(`/api/avenca/stats?period=${targetPeriod}`, {
          cache: 'no-store',
        });
        const json = (await res.json()) as {
          ok?: boolean;
          stats?: AvencaStatsSummary;
          error?: string;
        };
        if (!res.ok || !json.ok || !json.stats) {
          onNotify(json.error ?? 'Erro ao carregar estatísticas.', 'alert');
          return;
        }
        setStats(json.stats);
      } catch {
        onNotify('Erro de rede ao carregar estatísticas.', 'alert');
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadStats(period);
  }, [loadStats, period]);

  const maxBucketPoints = stats
    ? Math.max(10, ...stats.series.map((pt) => pt.points))
    : 10;

  return (
    <div className={styles.stack}>
      <div className={styles.rowBetween}>
        <div>
          <strong className={styles.stepTitle}>Estatísticas Reais do D1</strong>
          <p className={styles.stepMeta}>
            Histórico consolidado a partir dos seus check-ins, sessões guiadas e bancada.
          </p>
        </div>
        <div className={styles.chipStrip}>
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className={`${styles.chip} ${period === opt.key ? styles.chipActive : ''}`}
              onClick={() => setPeriod(opt.key)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !stats ? (
        <Card compact>
          <p className={styles.stepMeta}>Calculando aderência real...</p>
        </Card>
      ) : stats ? (
        <>
          <div className={styles.kpiGrid4}>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>
                <ShieldCheck size={12} style={{ display: 'inline', marginRight: 4 }} />
                Aderência ({stats.activeDaysCount}/{stats.totalDaysInWindow}d)
              </span>
              <span className={styles.kpiValue}>{stats.adherencePct}%</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>
                <Flame size={12} style={{ display: 'inline', marginRight: 4 }} />
                Pontos no período
              </span>
              <span className={styles.kpiValue}>{stats.totalPoints}</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>
                <Sparkles size={12} style={{ display: 'inline', marginRight: 4 }} />
                Sessões assistidas
              </span>
              <span className={styles.kpiValue}>{stats.assistedSessions}</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>
                <Droplets size={12} style={{ display: 'inline', marginRight: 4 }} />
                Reforços FPS
              </span>
              <span className={styles.kpiValue}>{stats.spfBoosts}</span>
            </div>
          </div>

          <Card compact>
            <div className={styles.stack}>
              <div className={styles.rowBetween}>
                <strong className={styles.stepTitle}>
                  <BarChart3 size={15} style={{ display: 'inline', marginRight: 6 }} />
                  Ritmo de Vitalidade
                </strong>
                <span className={styles.kpiLabel}>Pontos acumulados por janela</span>
              </div>

              {stats.series.every((pt) => pt.points === 0 && pt.sessionsCount === 0) ? (
                <EmptyState
                  title="Ainda sem registros neste período"
                  description="Conclua uma rotina guiada ou faça um check-in no painel Hoje para iniciar a curva real."
                />
              ) : (
                <div className={styles.barChart} role="img" aria-label="Gráfico de pontos por período">
                  {stats.series.map((pt) => {
                    const heightPct = Math.round((pt.points / maxBucketPoints) * 100);
                    return (
                      <div key={pt.date} className={styles.barCol} title={`${pt.label}: ${pt.points} pts`}>
                        <div className={styles.barTrack}>
                          <div
                            className={styles.barFill}
                            style={{ height: `${pt.points > 0 ? Math.max(8, heightPct) : 0}%` }}
                          />
                        </div>
                        <span className={styles.barLabel}>{pt.label}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          <div className={styles.layoutGrid}>
            <Card compact>
              <div className={styles.stack}>
                <strong className={styles.stepTitle}>Top 5 Produtos Mais Usados</strong>
                {stats.topProducts.length === 0 ? (
                  <EmptyState
                    title="Sem contagem de uso ainda"
                    description="Cada sessão concluída no Player incrementa automaticamente o uso dos frascos."
                  />
                ) : (
                  <div className={styles.stack}>
                    {stats.topProducts.map((prod, idx) => (
                      <div key={prod.id} className={styles.stepRow}>
                        <span className={styles.stepOrder}>{idx + 1}</span>
                        <ProductBottle
                          style={prod.bottleStyle}
                          tone={prod.bottleTone}
                          accentColor={prod.accentColor}
                          volume={prod.volume}
                          usageCount={prod.usageCount}
                          scale="sm"
                        />
                        <div className={styles.stepCopy}>
                          <strong className={styles.stepTitle}>{prod.name}</strong>
                          <span className={styles.stepMeta}>
                            {prod.brand || 'Bancada pessoal'} · {prod.volume}
                          </span>
                        </div>
                        <span className={styles.badgeOk}>{prod.usageCount}×</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            <Card compact>
              <div className={styles.stack}>
                <strong className={styles.stepTitle}>Feed de Vitalidade Recente</strong>
                {stats.vitalityFeed.length === 0 ? (
                  <EmptyState
                    title="Nenhum evento recente"
                    description="Pontos de rotinas, reforços FPS e missões diárias aparecem aqui."
                  />
                ) : (
                  <div className={styles.stack}>
                    {stats.vitalityFeed.slice(0, 12).map((item) => (
                      <div key={item.id} className={styles.rowBetween}>
                        <div>
                          <strong className={styles.stepTitle}>
                            {ACTION_LABELS[item.actionType] ?? item.actionType}
                          </strong>
                          <p className={styles.stepMeta}>{item.loggedDate}</p>
                        </div>
                        <span className={styles.badgeOk}>+{item.points} pts</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
