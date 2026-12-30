'use client';

import React, { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { formatShortDate } from '@/core/time';
import type { FinanceEntryType } from '@/core/types';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Financas.module.scss';

function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function FinancasView() {
  const { state, logicalToday, addFinanceEntry, deleteFinanceEntry } = useHub();
  const [type, setType] = useState<FinanceEntryType>('expense');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Alimentação');

  const totals = useMemo(() => {
    let expenses = 0;
    let savings = 0;
    for (const item of state.financeEntries) {
      if (item.type === 'expense') expenses += item.amount;
      else savings += item.amount;
    }
    return { expenses, savings, balance: savings - expenses };
  }, [state.financeEntries]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(amount.replace(',', '.'));
    if (!description.trim() || !Number.isFinite(numeric) || numeric <= 0) return;
    addFinanceEntry({ type, description, amount: numeric, category });
    setDescription('');
    setAmount('');
  }

  return (
    <ModuleGuard moduleId="financas">
      <PageHeader
        title="Finanças Lite"
        subtitle="Preview · não soma pontos no streak"
        backHref="/"
      />

      <div className={styles.page}>
        <Card>
          <div className={styles.sectionCard}>
            <span className={styles.previewTag}>Preview · Fase 3 (armazenamento local)</span>
            <div className={styles.totalsGrid}>
              <div className={styles.totalBox}>
                <span className={styles.totalLabel}>Gastos</span>
                <span className={styles.totalValue}>{formatBrl(totals.expenses)}</span>
              </div>
              <div className={styles.totalBox}>
                <span className={styles.totalLabel}>Economia</span>
                <span className={styles.totalValue}>{formatBrl(totals.savings)}</span>
              </div>
              <div className={styles.totalBox}>
                <span className={styles.totalLabel}>Saldo</span>
                <span className={styles.totalValue}>{formatBrl(totals.balance)}</span>
              </div>
            </div>
            <p className={styles.disclaimer}>
              Recorte enxuto para testar lançamento rápido. Integrações bancárias ficam fora de
              escopo.
            </p>
          </div>
        </Card>

        <Card>
          <form onSubmit={handleSubmit} className={styles.sectionCard}>
            <div className={styles.segmented} role="tablist" aria-label="Tipo de lançamento">
              <button
                type="button"
                role="tab"
                aria-selected={type === 'expense'}
                className={`${styles.segBtn} ${type === 'expense' ? styles.segActive : ''}`}
                onClick={() => {
                  setType('expense');
                  setCategory('Alimentação');
                }}
              >
                Gasto
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={type === 'saving'}
                className={`${styles.segBtn} ${type === 'saving' ? styles.segActive : ''}`}
                onClick={() => {
                  setType('saving');
                  setCategory('Reserva');
                }}
              >
                Economia
              </button>
            </div>

            <Input
              id="fin-desc"
              label="Descrição"
              placeholder={type === 'expense' ? 'Ex.: Supermercado' : 'Ex.: Aporte reserva'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />

            <div className={styles.row2}>
              <Input
                id="fin-amount"
                inputMode="decimal"
                label="Valor (R$)"
                placeholder="0,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
              <Select
                id="fin-category"
                label="Categoria"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="Alimentação">Alimentação</option>
                <option value="Casa">Casa</option>
                <option value="Saúde">Saúde</option>
                <option value="Mobilidade">Mobilidade</option>
                <option value="Reserva">Reserva</option>
                <option value="Geral">Geral</option>
              </Select>
            </div>

            <Button type="submit" variant="primary" fullWidth>
              Adicionar lançamento
            </Button>
          </form>
        </Card>

        <SectionHeader title="Lançamentos locais" />
        {state.financeEntries.length === 0 ? (
          <EmptyState
            title="Sem lançamentos"
            description="Registre um gasto ou economia acima para visualizar o saldo simples."
          />
        ) : (
          <div className={styles.list}>
            {state.financeEntries.map((item) => (
              <div key={item.id} className={styles.row}>
                <div className={styles.copy}>
                  <span className={styles.title}>{item.description}</span>
                  <span className={styles.meta}>
                    {item.logicalDate === logicalToday ? 'Hoje' : formatShortDate(item.logicalDate)}{' '}
                    · {item.category}
                  </span>
                </div>
                <span
                  className={
                    item.type === 'expense' ? styles.amountExpense : styles.amountSaving
                  }
                >
                  {item.type === 'expense' ? '−' : '+'} {formatBrl(item.amount)}
                </span>
                <button
                  type="button"
                  className={styles.deleteBtn}
                  onClick={() => deleteFinanceEntry(item.id)}
                  aria-label={`Remover ${item.description}`}
                >
                  <Trash2 size={16} strokeWidth={1.75} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModuleGuard>
  );
}
