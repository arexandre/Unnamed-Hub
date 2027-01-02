'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  FINANCE_ACCOUNT_TYPE_LABELS,
  FINANCE_CATEGORIES,
  formatBRL,
  formatCentsToMaskedInput,
  getFinanceCategoryLabel,
  parseMaskedInputToCents,
  splitHouseholdAmountCents,
  type AccountBalanceSummary,
  type CategoryBudgetProgress,
  type FinanceAccountInput,
  type FinanceAccountType,
  type FinanceBudgetInput,
  type FinanceRecurringBillInput,
  type FinanceRecurringType,
  type FinanceTransactionInput,
  type FinanceTxStatus,
  type FinanceTxType,
  type MonthlyFinancesSummary,
  type ProjectedRecurringBill,
} from '@/core/finances/money';
import { formatMonthLabelPt, shiftMonthYm } from '@/core/sprint3/calendar';
import { formatShortDate } from '@/core/time';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import styles from './Financas.module.scss';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';

type FinancasTab = 'resumo' | 'lancamentos' | 'fixas' | 'contas';

const PRIVACY_KEY = 'hub_finances_privacy_v1';

interface FinancasOverviewPayload {
  ok: true;
  month: string;
  logicalToday: string;
  consolidatedBalanceCents: number;
  summary: MonthlyFinancesSummary;
  accounts: FinanceAccountInput[];
  accountBalances: AccountBalanceSummary[];
  transactions: FinanceTransactionInput[];
  recurringBills: FinanceRecurringBillInput[];
  projectedBills: ProjectedRecurringBill[];
  budgets: FinanceBudgetInput[];
  budgetProgress: CategoryBudgetProgress[];
}

export function FinancasView() {
  const { dataVersion, notifyDataChanged } = useSession();

  const initialToday = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/Sao_Paulo',
  });

  const [tab, setTab] = useState<FinancasTab>('resumo');
  const [monthYm, setMonthYm] = useState<string>(() => initialToday.slice(0, 7));
  const [privacyMode, setPrivacyMode] = useState(false);

  const [data, setData] = useState<FinancasOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Filters (Lançamentos)
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [filterAccount, setFilterAccount] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterHouseholdOnly, setFilterHouseholdOnly] = useState(false);

  // New / Edit Transaction
  const [txType, setTxType] = useState<FinanceTxType>('expense');
  const [txTitle, setTxTitle] = useState('');
  const [txMasked, setTxMasked] = useState('0,00');
  const [txCategory, setTxCategory] = useState<string>('alimentacao');
  const [txDate, setTxDate] = useState(initialToday);
  const [txAccountId, setTxAccountId] = useState('');
  const [txStatus, setTxStatus] = useState<FinanceTxStatus>('paid');
  const [txHousehold, setTxHousehold] = useState(false);
  const [txSplitCount, setTxSplitCount] = useState('2');

  const [editingTx, setEditingTx] = useState<FinanceTransactionInput | null>(null);
  const [editTxTitle, setEditTxTitle] = useState('');
  const [editTxMasked, setEditTxMasked] = useState('0,00');
  const [editTxType, setEditTxType] = useState<FinanceTxType>('expense');
  const [editTxCategory, setEditTxCategory] = useState('geral');
  const [editTxDate, setEditTxDate] = useState(initialToday);
  const [editTxStatus, setEditTxStatus] = useState<FinanceTxStatus>('paid');
  const [editTxHousehold, setEditTxHousehold] = useState(false);
  const [editTxSplitCount, setEditTxSplitCount] = useState('2');

  // New Recurring Bill
  const [billType, setBillType] = useState<FinanceRecurringType>('expense');
  const [billTitle, setBillTitle] = useState('');
  const [billMasked, setBillMasked] = useState('0,00');
  const [billCategory, setBillCategory] = useState('fixo');
  const [billDueDay, setBillDueDay] = useState('10');
  const [billAccountId, setBillAccountId] = useState('');
  const [billHousehold, setBillHousehold] = useState(false);
  const [billSplitCount, setBillSplitCount] = useState('2');

  // New Account
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<FinanceAccountType>('checking');
  const [accBalanceMasked, setAccBalanceMasked] = useState('0,00');
  const [accLimitMasked, setAccLimitMasked] = useState('0,00');
  const [accClosingDay, setAccClosingDay] = useState('');
  const [accDueDay, setAccDueDay] = useState('');

  // New Budget
  const [budCategory, setBudCategory] = useState('alimentacao');
  const [budLimitMasked, setBudLimitMasked] = useState('0,00');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PRIVACY_KEY);
      if (saved === 'true') setPrivacyMode(true);
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  function togglePrivacy() {
    setPrivacyMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PRIVACY_KEY, String(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }

  const fmt = useCallback(
    (cents: number, opts?: { showSign?: boolean }) =>
      formatBRL(cents, { masked: privacyMode, showSign: opts?.showSign }),
    [privacyMode]
  );

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setErrorMsg('');
    window.setTimeout(() => setNotice(''), 3000);
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/financas?month=${encodeURIComponent(monthYm)}`, {
        cache: 'no-store',
      });
      const json = (await res.json()) as FinancasOverviewPayload & { error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error ?? 'Não foi possível carregar os dados financeiros.');
        return;
      }
      setData(json);
      if (!txAccountId && json.accounts.length > 0) {
        const active = json.accounts.find((a) => !a.isArchived);
        if (active) setTxAccountId(active.id);
      }
    } catch {
      setErrorMsg('Sem conexão ao carregar Finanças.');
    } finally {
      setLoading(false);
    }
  }, [monthYm, txAccountId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, dataVersion]);

  const activeAccounts = useMemo(
    () => (data?.accounts ?? []).filter((a) => !a.isArchived),
    [data?.accounts]
  );

  const accountNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of data?.accounts ?? []) {
      map.set(acc.id, acc.name);
    }
    return map;
  }, [data?.accounts]);

  const filteredTransactions = useMemo(() => {
    const list = data?.transactions ?? [];
    return list.filter((tx) => {
      if (filterType !== 'all' && tx.txType !== filterType) return false;
      if (filterAccount !== 'all' && tx.accountId !== filterAccount) return false;
      if (filterCategory !== 'all' && tx.category !== filterCategory) return false;
      if (filterHouseholdOnly && !tx.isHousehold) return false;
      return true;
    });
  }, [data?.transactions, filterType, filterAccount, filterCategory, filterHouseholdOnly]);

  function handleMaskedChange(raw: string, setter: (v: string) => void) {
    const cents = parseMaskedInputToCents(raw);
    setter(formatCentsToMaskedInput(cents));
  }

  async function handleCreateTransaction(e: React.FormEvent) {
    e.preventDefault();
    const amountCents = parseMaskedInputToCents(txMasked);
    if (!txTitle.trim() || amountCents <= 0 || busyKey) return;
    setBusyKey('create_tx');
    setErrorMsg('');
    try {
      const res = await fetch('/api/financas/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          txType,
          title: txTitle.trim(),
          amountCents,
          category: txCategory,
          txDate,
          accountId: txAccountId || undefined,
          status: txStatus,
          isHousehold: txHousehold,
          splitCount: Number(txSplitCount) || 2,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error ?? 'Erro ao salvar lançamento.');
        return;
      }
      setTxTitle('');
      setTxMasked('0,00');
      setTxHousehold(false);
      showNotice('Lançamento registrado.');
      await loadOverview();
      notifyDataChanged();
    } catch {
      setErrorMsg('Sem conexão ao salvar lançamento.');
    } finally {
      setBusyKey(null);
    }
  }

  function openEditTx(tx: FinanceTransactionInput) {
    setEditingTx(tx);
    setEditTxTitle(tx.title);
    setEditTxMasked(formatCentsToMaskedInput(tx.amountCents));
    setEditTxType(tx.txType);
    setEditTxCategory(tx.category);
    setEditTxDate(tx.txDate);
    setEditTxStatus(tx.status);
    setEditTxHousehold(tx.isHousehold);
    setEditTxSplitCount(String(tx.splitCount || 2));
  }

  async function handleSaveEditTx(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTx || busyKey) return;
    setBusyKey('edit_tx');
    try {
      const res = await fetch(`/api/financas/transactions/${encodeURIComponent(editingTx.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTxTitle.trim(),
          amountCents: parseMaskedInputToCents(editTxMasked),
          txType: editTxType,
          category: editTxCategory,
          txDate: editTxDate,
          status: editTxStatus,
          isHousehold: editTxHousehold,
          splitCount: Number(editTxSplitCount) || 2,
        }),
      });
      if (res.ok) {
        setEditingTx(null);
        showNotice('Lançamento atualizado.');
        await loadOverview();
        notifyDataChanged();
      } else {
        setErrorMsg('Erro ao atualizar lançamento.');
      }
    } catch {
      setErrorMsg('Sem conexão ao atualizar.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteTx(id: string) {
    if (busyKey) return;
    setBusyKey(`del_tx_${id}`);
    try {
      const res = await fetch(`/api/financas/transactions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showNotice('Lançamento removido.');
        await loadOverview();
        notifyDataChanged();
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateBill(e: React.FormEvent) {
    e.preventDefault();
    const amountCents = parseMaskedInputToCents(billMasked);
    if (!billTitle.trim() || amountCents <= 0 || busyKey) return;
    setBusyKey('create_bill');
    try {
      const res = await fetch('/api/financas/recurring', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          txType: billType,
          title: billTitle.trim(),
          amountCents,
          category: billCategory,
          dueDay: Number(billDueDay) || 10,
          accountId: billAccountId || null,
          isHousehold: billHousehold,
          splitCount: Number(billSplitCount) || 2,
        }),
      });
      if (res.ok) {
        setBillTitle('');
        setBillMasked('0,00');
        setBillHousehold(false);
        showNotice('Conta fixa salva.');
        await loadOverview();
        notifyDataChanged();
      } else {
        setErrorMsg('Erro ao salvar conta fixa.');
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePayBill(bill: ProjectedRecurringBill) {
    if (busyKey || bill.isPaid) return;
    setBusyKey(`pay_${bill.billId}`);
    try {
      const res = await fetch(
        `/api/financas/recurring/${encodeURIComponent(bill.billId)}/pay`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ monthYm }),
        }
      );
      if (res.ok) {
        showNotice(`"${bill.title}" marcada como paga.`);
        await loadOverview();
        notifyDataChanged();
      } else {
        setErrorMsg('Não foi possível registrar o pagamento.');
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteBill(id: string) {
    if (busyKey) return;
    setBusyKey(`del_bill_${id}`);
    try {
      const res = await fetch(`/api/financas/recurring/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showNotice('Conta fixa removida.');
        await loadOverview();
        notifyDataChanged();
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!accName.trim() || busyKey) return;
    setBusyKey('create_acc');
    try {
      const res = await fetch('/api/financas/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: accName.trim(),
          accountType: accType,
          initialBalanceCents: parseMaskedInputToCents(accBalanceMasked),
          creditLimitCents:
            accType === 'credit_card' ? parseMaskedInputToCents(accLimitMasked) : 0,
          closingDay: accType === 'credit_card' && accClosingDay ? Number(accClosingDay) : null,
          dueDay: accType === 'credit_card' && accDueDay ? Number(accDueDay) : null,
        }),
      });
      if (res.ok) {
        setAccName('');
        setAccBalanceMasked('0,00');
        setAccLimitMasked('0,00');
        setAccClosingDay('');
        setAccDueDay('');
        showNotice('Conta adicionada.');
        await loadOverview();
      } else {
        setErrorMsg('Erro ao criar conta.');
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleArchiveAccount(id: string) {
    if (busyKey) return;
    setBusyKey(`arch_acc_${id}`);
    try {
      const res = await fetch(`/api/financas/accounts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showNotice('Conta arquivada.');
        await loadOverview();
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSaveBudget(e: React.FormEvent) {
    e.preventDefault();
    const limitCents = parseMaskedInputToCents(budLimitMasked);
    if (limitCents <= 0 || busyKey) return;
    setBusyKey('save_bud');
    try {
      const res = await fetch('/api/financas/budgets', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: budCategory,
          monthlyLimitCents: limitCents,
        }),
      });
      if (res.ok) {
        setBudLimitMasked('0,00');
        showNotice('Teto mensal salvo.');
        await loadOverview();
      } else {
        setErrorMsg('Erro ao salvar teto.');
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteBudget(category: string) {
    if (busyKey) return;
    setBusyKey(`del_bud_${category}`);
    try {
      const res = await fetch(
        `/api/financas/budgets?category=${encodeURIComponent(category)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        showNotice('Teto removido.');
        await loadOverview();
      }
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <ModuleGuard moduleId="financas">
      <PageHeader
        title="Finanças"
        subtitle="Contas, lançamentos, contas fixas e tetos"
        backHref="/"
        right={
          <button
            type="button"
            className={styles.privacyBtn}
            onClick={togglePrivacy}
            aria-label={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
            title={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
          >
            {privacyMode ? (
              <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Eye size={18} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        }
      />

      <div className={styles.page}>
        <div className={styles.monthBar}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setMonthYm((m) => shiftMonthYm(m, -1))}
            aria-label="Mês anterior"
          >
            <ChevronLeft size={18} strokeWidth={1.75} />
          </button>
          <h2 className={styles.monthTitle}>{formatMonthLabelPt(monthYm)}</h2>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setMonthYm((m) => shiftMonthYm(m, 1))}
            aria-label="Próximo mês"
          >
            <ChevronRight size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Abas de Finanças">
          {(
            [
              { key: 'resumo', label: 'Resumo' },
              { key: 'lancamentos', label: 'Lançamentos' },
              { key: 'fixas', label: 'Contas Fixas' },
              { key: 'contas', label: 'Contas & Tetos' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              className={`${styles.tabBtn} ${tab === item.key ? styles.tabActive : ''}`}
              onClick={() => setTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {notice ? <p className={styles.feedbackOk}>{notice}</p> : null}
        {errorMsg ? <p className={styles.feedbackErr}>{errorMsg}</p> : null}

        {loading && !data ? (
          <HubLoadingScreen variant="panel" label="Carregando Finanças..." onRetry={() => void loadOverview()} />
        ) : data ? (
          <>
            {tab === 'resumo' ? (
              <div className={styles.grid2}>
                <Card>
                  <div className={styles.sectionCard}>
                    <SectionHeader title="Balanço do mês" />
                    <div className={styles.heroBalance}>
                      <span className={styles.totalLabel}>Saldo consolidado (contas ativas)</span>
                      <span
                        className={`${styles.heroValue} ${privacyMode ? styles.maskedValue : ''}`}
                      >
                        {fmt(data.consolidatedBalanceCents)}
                      </span>
                    </div>
                    <div className={styles.totalsGrid}>
                      <div className={styles.totalBox}>
                        <span className={styles.totalLabel}>Entradas</span>
                        <span
                          className={`${styles.totalValue} ${styles.textOk} ${
                            privacyMode ? styles.maskedValue : ''
                          }`}
                        >
                          {fmt(data.summary.incomeCents)}
                        </span>
                      </div>
                      <div className={styles.totalBox}>
                        <span className={styles.totalLabel}>Saídas</span>
                        <span
                          className={`${styles.totalValue} ${styles.textAlert} ${
                            privacyMode ? styles.maskedValue : ''
                          }`}
                        >
                          {fmt(data.summary.expenseCents)}
                        </span>
                      </div>
                      <div className={styles.totalBox}>
                        <span className={styles.totalLabel}>Líquido</span>
                        <span
                          className={`${styles.totalValue} ${
                            data.summary.netCents >= 0 ? styles.textOk : styles.textAlert
                          } ${privacyMode ? styles.maskedValue : ''}`}
                        >
                          {fmt(data.summary.netCents, { showSign: true })}
                        </span>
                      </div>
                    </div>
                    {data.summary.pendingExpenseCents > 0 ? (
                      <p className={styles.meta}>
                        Pendente a pagar no mês:{' '}
                        <strong className={privacyMode ? styles.maskedValue : ''}>
                          {fmt(data.summary.pendingExpenseCents)}
                        </strong>
                      </p>
                    ) : null}
                  </div>
                </Card>

                <Card>
                  <div className={styles.sectionCard}>
                    <SectionHeader title="Contas ativas" />
                    {data.accountBalances.length === 0 ? (
                      <p className={styles.meta}>
                        Nenhuma conta cadastrada ainda. Crie sua primeira conta em Contas &amp; Tetos
                        ou adicione um lançamento para começar.
                      </p>
                    ) : (
                      <div className={styles.compactList}>
                        {data.accountBalances.map((acc) => (
                          <div key={acc.accountId} className={styles.compactRow}>
                            <div className={styles.copy}>
                              <span className={styles.title}>{acc.name}</span>
                              <span className={styles.meta}>
                                {FINANCE_ACCOUNT_TYPE_LABELS[acc.accountType]}
                              </span>
                            </div>
                            <span
                              className={`${styles.amountNeutral} ${
                                privacyMode ? styles.maskedValue : ''
                              }`}
                            >
                              {fmt(acc.currentBalanceCents)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>

                <Card>
                  <div className={styles.sectionCard}>
                    <SectionHeader title="Teto por categoria" />
                    {data.budgetProgress.length === 0 ? (
                      <p className={styles.meta}>
                        Defina limites mensais em Contas &amp; Tetos para acompanhar o consumo por
                        categoria.
                      </p>
                    ) : (
                      <div className={styles.budgetList}>
                        {data.budgetProgress.map((b) => (
                          <div key={b.category} className={styles.budgetItem}>
                            <div className={styles.budgetTop}>
                              <span className={styles.title}>{b.label}</span>
                              <span
                                className={`${styles.meta} ${privacyMode ? styles.maskedValue : ''}`}
                              >
                                {fmt(b.spentCents)} / {fmt(b.limitCents)} ({b.percent}%)
                              </span>
                            </div>
                            <div className={styles.progressTrack}>
                              <div
                                className={`${styles.progressFill} ${
                                  b.tone === 'red'
                                    ? styles.fillRed
                                    : b.tone === 'cobalt'
                                    ? styles.fillCobalt
                                    : styles.fillGreen
                                }`}
                                style={{ width: `${Math.min(100, b.percent)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>

                <Card>
                  <div className={styles.sectionCard}>
                    <SectionHeader title="Despesas da Casa" />
                    <div className={styles.row2}>
                      <div className={styles.totalBox}>
                        <span className={styles.totalLabel}>Total compartilhado</span>
                        <span
                          className={`${styles.totalValue} ${
                            privacyMode ? styles.maskedValue : ''
                          }`}
                        >
                          {fmt(data.summary.householdTotalCents)}
                        </span>
                      </div>
                      <div className={styles.totalBox}>
                        <span className={styles.totalLabel}>Sua parte proporcional</span>
                        <span
                          className={`${styles.totalValue} ${
                            privacyMode ? styles.maskedValue : ''
                          }`}
                        >
                          {fmt(data.summary.householdUserShareCents)}
                        </span>
                      </div>
                    </div>
                    <p className={styles.meta}>
                      Calculado em centavos inteiros com divisão exata usando o campo{' '}
                      <code>split_count</code> de cada despesa compartilhada.
                    </p>
                  </div>
                </Card>
              </div>
            ) : null}

            {tab === 'lancamentos' ? (
              <div className={styles.grid2}>
                <Card>
                  <form onSubmit={(e) => void handleCreateTransaction(e)} className={styles.sectionCard}>
                    <SectionHeader title="Novo lançamento" />
                    <div className={styles.segmented} role="tablist" aria-label="Tipo">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={txType === 'expense'}
                        className={`${styles.segBtn} ${txType === 'expense' ? styles.segActive : ''}`}
                        onClick={() => setTxType('expense')}
                      >
                        Saída
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={txType === 'income'}
                        className={`${styles.segBtn} ${txType === 'income' ? styles.segActive : ''}`}
                        onClick={() => setTxType('income')}
                      >
                        Entrada
                      </button>
                    </div>

                    <Input
                      id="fin-tx-title"
                      label="Descrição"
                      placeholder="Ex.: Mercado da semana"
                      value={txTitle}
                      onChange={(e) => setTxTitle(e.target.value)}
                      required
                    />

                    <div className={styles.row2}>
                      <Input
                        id="fin-tx-amount"
                        label="Valor (R$)"
                        inputMode="numeric"
                        value={txMasked}
                        onChange={(e) => handleMaskedChange(e.target.value, setTxMasked)}
                        required
                      />
                      <Input
                        id="fin-tx-date"
                        type="date"
                        label="Data"
                        value={txDate}
                        onChange={(e) => setTxDate(e.target.value)}
                        required
                      />
                    </div>

                    <div className={styles.row2}>
                      <Select
                        id="fin-tx-cat"
                        label="Categoria"
                        value={txCategory}
                        onChange={(e) => setTxCategory(e.target.value)}
                      >
                        {FINANCE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {getFinanceCategoryLabel(cat)}
                          </option>
                        ))}
                      </Select>
                      <Select
                        id="fin-tx-status"
                        label="Status"
                        value={txStatus}
                        onChange={(e) => setTxStatus(e.target.value as FinanceTxStatus)}
                      >
                        <option value="paid">Pago / Recebido</option>
                        <option value="pending">Pendente</option>
                      </Select>
                    </div>

                    {activeAccounts.length > 0 ? (
                      <Select
                        id="fin-tx-acc"
                        label="Conta"
                        value={txAccountId}
                        onChange={(e) => setTxAccountId(e.target.value)}
                      >
                        {activeAccounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </Select>
                    ) : null}

                    <Toggle
                      checked={txHousehold}
                      onChange={setTxHousehold}
                      label="Despesa compartilhada da casa"
                      description="Divide o valor proporcionalmente entre os moradores."
                    />

                    {txHousehold ? (
                      <Input
                        id="fin-tx-split"
                        type="number"
                        min={1}
                        max={20}
                        label="Dividir por quantas pessoas?"
                        value={txSplitCount}
                        onChange={(e) => setTxSplitCount(e.target.value)}
                      />
                    ) : null}

                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      disabled={busyKey === 'create_tx'}
                    >
                      {busyKey === 'create_tx' ? 'Salvando...' : 'Adicionar lançamento'}
                    </Button>
                  </form>
                </Card>

                <div className={styles.sectionCard}>
                  <Card compact>
                    <div className={styles.filtersWrap}>
                      <div className={styles.filterChips}>
                        {(
                          [
                            { key: 'all', label: 'Todos' },
                            { key: 'income', label: 'Entradas' },
                            { key: 'expense', label: 'Saídas' },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.key}
                            type="button"
                            className={`${styles.chipBtn} ${
                              filterType === f.key ? styles.chipActive : ''
                            }`}
                            onClick={() => setFilterType(f.key)}
                          >
                            {f.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          className={`${styles.chipBtn} ${
                            filterHouseholdOnly ? styles.chipActive : ''
                          }`}
                          onClick={() => setFilterHouseholdOnly((v) => !v)}
                        >
                          Só da casa
                        </button>
                      </div>
                      <div className={styles.row2}>
                        <Select
                          id="filter-acc"
                          label="Conta"
                          value={filterAccount}
                          onChange={(e) => setFilterAccount(e.target.value)}
                        >
                          <option value="all">Todas</option>
                          {data.accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </Select>
                        <Select
                          id="filter-cat"
                          label="Categoria"
                          value={filterCategory}
                          onChange={(e) => setFilterCategory(e.target.value)}
                        >
                          <option value="all">Todas</option>
                          {FINANCE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {getFinanceCategoryLabel(c)}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>
                  </Card>

                  {filteredTransactions.length === 0 ? (
                    <EmptyState
                      title="Nenhum lançamento neste filtro"
                      description="Adicione uma entrada ou saída ao lado ou ajuste os filtros."
                    />
                  ) : (
                    <div className={styles.list}>
                      {filteredTransactions.map((tx) => {
                        const splitShare = tx.isHousehold
                          ? splitHouseholdAmountCents(tx.amountCents, tx.splitCount).perPersonCents
                          : null;
                        return (
                          <div key={tx.id} className={styles.row}>
                            <div className={styles.copy}>
                              <span className={styles.title}>{tx.title}</span>
                              <span className={styles.meta}>
                                {formatShortDate(tx.txDate)} · {getFinanceCategoryLabel(tx.category)}{' '}
                                · {accountNameMap.get(tx.accountId) ?? 'Conta'}
                                {tx.status === 'pending' ? ' · Pendente' : ''}
                                {tx.isHousehold && splitShare !== null
                                  ? ` · Casa (${fmt(splitShare)}/pessoa)`
                                  : ''}
                              </span>
                            </div>
                            <span
                              className={`${
                                tx.txType === 'income' ? styles.amountSaving : styles.amountExpense
                              } ${privacyMode ? styles.maskedValue : ''}`}
                            >
                              {tx.txType === 'income' ? '+' : '−'} {fmt(tx.amountCents)}
                            </span>
                            <button
                              type="button"
                              className={styles.miniBtn}
                              onClick={() => openEditTx(tx)}
                              aria-label={`Editar ${tx.title}`}
                            >
                              <Pencil size={15} strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              className={styles.deleteBtn}
                              onClick={() => void handleDeleteTx(tx.id)}
                              aria-label={`Remover ${tx.title}`}
                            >
                              <Trash2 size={15} strokeWidth={1.75} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {tab === 'fixas' ? (
              <div className={styles.grid2}>
                <Card>
                  <form onSubmit={(e) => void handleCreateBill(e)} className={styles.sectionCard}>
                    <SectionHeader title="Nova conta fixa ou receita recorrente" />
                    <div className={styles.segmented} role="tablist" aria-label="Tipo recorrente">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={billType === 'expense'}
                        className={`${styles.segBtn} ${billType === 'expense' ? styles.segActive : ''}`}
                        onClick={() => setBillType('expense')}
                      >
                        Despesa fixa
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={billType === 'income'}
                        className={`${styles.segBtn} ${billType === 'income' ? styles.segActive : ''}`}
                        onClick={() => setBillType('income')}
                      >
                        Receita fixa
                      </button>
                    </div>

                    <Input
                      id="fin-bill-title"
                      label="Nome"
                      placeholder="Ex.: Aluguel, Internet, Salário"
                      value={billTitle}
                      onChange={(e) => setBillTitle(e.target.value)}
                      required
                    />
                    <div className={styles.row2}>
                      <Input
                        id="fin-bill-amount"
                        label="Valor (R$)"
                        inputMode="numeric"
                        value={billMasked}
                        onChange={(e) => handleMaskedChange(e.target.value, setBillMasked)}
                        required
                      />
                      <Input
                        id="fin-bill-day"
                        type="number"
                        min={1}
                        max={31}
                        label="Dia do vencimento"
                        value={billDueDay}
                        onChange={(e) => setBillDueDay(e.target.value)}
                        required
                      />
                    </div>
                    <div className={styles.row2}>
                      <Select
                        id="fin-bill-cat"
                        label="Categoria"
                        value={billCategory}
                        onChange={(e) => setBillCategory(e.target.value)}
                      >
                        {FINANCE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {getFinanceCategoryLabel(c)}
                          </option>
                        ))}
                      </Select>
                      <Select
                        id="fin-bill-acc"
                        label="Conta padrão"
                        value={billAccountId}
                        onChange={(e) => setBillAccountId(e.target.value)}
                      >
                        <option value="">Conta principal</option>
                        {activeAccounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <Toggle
                      checked={billHousehold}
                      onChange={setBillHousehold}
                      label="Compartilhada da casa"
                    />
                    {billHousehold ? (
                      <Input
                        id="fin-bill-split"
                        type="number"
                        min={1}
                        max={20}
                        label="Dividir por"
                        value={billSplitCount}
                        onChange={(e) => setBillSplitCount(e.target.value)}
                      />
                    ) : null}
                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      disabled={busyKey === 'create_bill'}
                    >
                      {busyKey === 'create_bill' ? 'Salvando...' : 'Adicionar conta fixa'}
                    </Button>
                  </form>
                </Card>

                <div className={styles.sectionCard}>
                  <SectionHeader title={`Status em ${formatMonthLabelPt(monthYm)}`} />
                  {data.projectedBills.length === 0 ? (
                    <EmptyState
                      title="Sem contas fixas cadastradas"
                      description="Cadastre aluguel, assinaturas ou salário para acompanhar vencimentos no Calendário e na Home."
                    />
                  ) : (
                    <div className={styles.list}>
                      {data.projectedBills.map((bill) => (
                        <div key={bill.billId} className={styles.billRow}>
                          <div className={styles.copy}>
                            <div className={styles.titleLine}>
                              <span className={styles.title}>{bill.title}</span>
                              <span
                                className={`${styles.badge} ${
                                  bill.isPaid
                                    ? styles.badgeOk
                                    : bill.isOverdue
                                    ? styles.badgeRed
                                    : bill.isDueSoon
                                    ? styles.badgeWarn
                                    : ''
                                }`}
                              >
                                {bill.isPaid
                                  ? 'Paga'
                                  : bill.isOverdue
                                  ? 'Atrasada'
                                  : bill.isDueSoon
                                  ? 'Vence em breve'
                                  : 'Pendente'}
                              </span>
                            </div>
                            <span className={styles.meta}>
                              Dia {formatShortDate(bill.dueDate)} ·{' '}
                              <span className={privacyMode ? styles.maskedValue : ''}>
                                {fmt(bill.amountCents)}
                              </span>
                            </span>
                          </div>
                          <div className={styles.billActions}>
                            {!bill.isPaid ? (
                              <Button
                                size="sm"
                                variant="primary"
                                disabled={busyKey === `pay_${bill.billId}`}
                                onClick={() => void handlePayBill(bill)}
                              >
                                <Check size={14} strokeWidth={2.2} />
                                <span>{bill.txType === 'income' ? 'Recebida' : 'Marcar como paga'}</span>
                              </Button>
                            ) : null}
                            <button
                              type="button"
                              className={styles.deleteBtn}
                              onClick={() => void handleDeleteBill(bill.billId)}
                              aria-label={`Excluir ${bill.title}`}
                            >
                              <Trash2 size={15} strokeWidth={1.75} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {tab === 'contas' ? (
              <div className={styles.grid2}>
                <div className={styles.sectionCard}>
                  <Card>
                    <form onSubmit={(e) => void handleCreateAccount(e)} className={styles.sectionCard}>
                      <SectionHeader title="Nova conta / cartão" />
                      <Input
                        id="fin-acc-name"
                        label="Nome da conta"
                        placeholder="Ex.: Nubank, Carteira, Reserva"
                        value={accName}
                        onChange={(e) => setAccName(e.target.value)}
                        required
                      />
                      <div className={styles.row2}>
                        <Select
                          id="fin-acc-type"
                          label="Tipo"
                          value={accType}
                          onChange={(e) => setAccType(e.target.value as FinanceAccountType)}
                        >
                          {(Object.keys(FINANCE_ACCOUNT_TYPE_LABELS) as FinanceAccountType[]).map(
                            (k) => (
                              <option key={k} value={k}>
                                {FINANCE_ACCOUNT_TYPE_LABELS[k]}
                              </option>
                            )
                          )}
                        </Select>
                        <Input
                          id="fin-acc-bal"
                          label="Saldo inicial (R$)"
                          inputMode="numeric"
                          value={accBalanceMasked}
                          onChange={(e) => handleMaskedChange(e.target.value, setAccBalanceMasked)}
                        />
                      </div>
                      {accType === 'credit_card' ? (
                        <div className={styles.row3}>
                          <Input
                            id="fin-acc-limit"
                            label="Limite (R$)"
                            inputMode="numeric"
                            value={accLimitMasked}
                            onChange={(e) => handleMaskedChange(e.target.value, setAccLimitMasked)}
                          />
                          <Input
                            id="fin-acc-close"
                            type="number"
                            min={1}
                            max={31}
                            label="Fecha dia"
                            value={accClosingDay}
                            onChange={(e) => setAccClosingDay(e.target.value)}
                          />
                          <Input
                            id="fin-acc-due"
                            type="number"
                            min={1}
                            max={31}
                            label="Vence dia"
                            value={accDueDay}
                            onChange={(e) => setAccDueDay(e.target.value)}
                          />
                        </div>
                      ) : null}
                      <Button
                        type="submit"
                        variant="primary"
                        fullWidth
                        disabled={busyKey === 'create_acc'}
                      >
                        Salvar conta
                      </Button>
                    </form>
                  </Card>

                  {activeAccounts.length > 0 ? (
                    <div className={styles.list}>
                      {activeAccounts.map((acc) => (
                        <div key={acc.id} className={styles.row}>
                          <div className={styles.copy}>
                            <span className={styles.title}>{acc.name}</span>
                            <span className={styles.meta}>
                              {FINANCE_ACCOUNT_TYPE_LABELS[acc.accountType]}
                              {acc.accountType === 'credit_card' && acc.dueDay
                                ? ` · Vence dia ${acc.dueDay}`
                                : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            className={styles.deleteBtn}
                            onClick={() => void handleArchiveAccount(acc.id)}
                            aria-label={`Arquivar ${acc.name}`}
                          >
                            <Trash2 size={15} strokeWidth={1.75} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className={styles.sectionCard}>
                  <Card>
                    <form onSubmit={(e) => void handleSaveBudget(e)} className={styles.sectionCard}>
                      <SectionHeader title="Teto mensal por categoria" />
                      <div className={styles.row2}>
                        <Select
                          id="fin-bud-cat"
                          label="Categoria"
                          value={budCategory}
                          onChange={(e) => setBudCategory(e.target.value)}
                        >
                          {FINANCE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {getFinanceCategoryLabel(c)}
                            </option>
                          ))}
                        </Select>
                        <Input
                          id="fin-bud-lim"
                          label="Limite mensal (R$)"
                          inputMode="numeric"
                          value={budLimitMasked}
                          onChange={(e) => handleMaskedChange(e.target.value, setBudLimitMasked)}
                          required
                        />
                      </div>
                      <Button
                        type="submit"
                        variant="secondary"
                        fullWidth
                        disabled={busyKey === 'save_bud'}
                      >
                        Salvar teto
                      </Button>
                    </form>
                  </Card>

                  {data.budgets.length > 0 ? (
                    <div className={styles.list}>
                      {data.budgets.map((bud) => (
                        <div key={bud.id} className={styles.row}>
                          <div className={styles.copy}>
                            <span className={styles.title}>
                              {getFinanceCategoryLabel(bud.category)}
                            </span>
                            <span
                              className={`${styles.meta} ${privacyMode ? styles.maskedValue : ''}`}
                            >
                              Limite: {fmt(bud.monthlyLimitCents)}
                            </span>
                          </div>
                          <button
                            type="button"
                            className={styles.deleteBtn}
                            onClick={() => void handleDeleteBudget(bud.category)}
                            aria-label={`Remover teto ${bud.category}`}
                          >
                            <Trash2 size={15} strokeWidth={1.75} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      <Sheet
        open={Boolean(editingTx)}
        onClose={() => setEditingTx(null)}
        title="Editar lançamento"
      >
        <form onSubmit={(e) => void handleSaveEditTx(e)} className={styles.sectionCard}>
          <div className={styles.segmented}>
            <button
              type="button"
              className={`${styles.segBtn} ${editTxType === 'expense' ? styles.segActive : ''}`}
              onClick={() => setEditTxType('expense')}
            >
              Saída
            </button>
            <button
              type="button"
              className={`${styles.segBtn} ${editTxType === 'income' ? styles.segActive : ''}`}
              onClick={() => setEditTxType('income')}
            >
              Entrada
            </button>
          </div>
          <Input
            id="edit-tx-title"
            label="Descrição"
            value={editTxTitle}
            onChange={(e) => setEditTxTitle(e.target.value)}
            required
          />
          <div className={styles.row2}>
            <Input
              id="edit-tx-amt"
              label="Valor (R$)"
              inputMode="numeric"
              value={editTxMasked}
              onChange={(e) => handleMaskedChange(e.target.value, setEditTxMasked)}
              required
            />
            <Input
              id="edit-tx-date"
              type="date"
              label="Data"
              value={editTxDate}
              onChange={(e) => setEditTxDate(e.target.value)}
              required
            />
          </div>
          <div className={styles.row2}>
            <Select
              id="edit-tx-cat"
              label="Categoria"
              value={editTxCategory}
              onChange={(e) => setEditTxCategory(e.target.value)}
            >
              {FINANCE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {getFinanceCategoryLabel(c)}
                </option>
              ))}
            </Select>
            <Select
              id="edit-tx-status"
              label="Status"
              value={editTxStatus}
              onChange={(e) => setEditTxStatus(e.target.value as FinanceTxStatus)}
            >
              <option value="paid">Pago / Recebido</option>
              <option value="pending">Pendente</option>
            </Select>
          </div>
          <Toggle
            checked={editTxHousehold}
            onChange={setEditTxHousehold}
            label="Despesa compartilhada da casa"
          />
          {editTxHousehold ? (
            <Input
              id="edit-tx-split"
              type="number"
              min={1}
              max={20}
              label="Dividir por"
              value={editTxSplitCount}
              onChange={(e) => setEditTxSplitCount(e.target.value)}
            />
          ) : null}
          <Button type="submit" variant="primary" fullWidth disabled={busyKey === 'edit_tx'}>
            Salvar alterações
          </Button>
        </form>
      </Sheet>
    </ModuleGuard>
  );
}
