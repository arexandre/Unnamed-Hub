import { addIsoDays, clampDayOfMonth } from '../calendar/recurrence';

export type FinanceAccountType =
  | 'checking'
  | 'cash'
  | 'credit_card'
  | 'savings'
  | 'investment';

export type FinanceTxType = 'income' | 'expense' | 'transfer';
export type FinanceTxStatus = 'paid' | 'pending';
export type FinanceRecurringType = 'income' | 'expense';

export const FINANCE_ACCOUNT_TYPE_LABELS: Record<FinanceAccountType, string> = {
  checking: 'Conta corrente',
  cash: 'Dinheiro',
  credit_card: 'Cartão de crédito',
  savings: 'Poupança / Reserva',
  investment: 'Investimentos',
};

export const FINANCE_CATEGORIES = [
  'geral',
  'moradia',
  'alimentacao',
  'transporte',
  'saude',
  'assinaturas',
  'lazer',
  'estudos',
  'salario',
  'extras',
  'fixo',
] as const;

export const FINANCE_CATEGORY_LABELS: Record<string, string> = {
  geral: 'Geral',
  moradia: 'Moradia',
  alimentacao: 'Alimentação',
  transporte: 'Transporte',
  saude: 'Saúde',
  assinaturas: 'Assinaturas',
  lazer: 'Lazer',
  estudos: 'Estudos',
  salario: 'Salário',
  extras: 'Extras',
  fixo: 'Contas fixas',
};

export function getFinanceCategoryLabel(category: string): string {
  return FINANCE_CATEGORY_LABELS[category.toLowerCase()] ?? category;
}

export function normalizeFinanceCategory(category: string): string {
  const cleaned = category
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]/g, '');
  return cleaned || 'geral';
}

export interface FinanceAccountInput {
  id: string;
  userId?: string;
  name: string;
  accountType: FinanceAccountType;
  initialBalanceCents: number;
  creditLimitCents: number;
  closingDay: number | null;
  dueDay: number | null;
  isArchived: boolean;
}

export interface FinanceTransactionInput {
  id: string;
  userId?: string;
  accountId: string;
  txType: FinanceTxType;
  title: string;
  category: string;
  amountCents: number;
  txDate: string; // YYYY-MM-DD
  status: FinanceTxStatus;
  isHousehold: boolean;
  splitCount: number;
  recurringBillId: string | null;
  notes: string;
}

export interface FinanceRecurringBillInput {
  id: string;
  userId?: string;
  accountId: string | null;
  txType: FinanceRecurringType;
  title: string;
  category: string;
  amountCents: number;
  dueDay: number; // 1..31
  isHousehold: boolean;
  splitCount: number;
  isActive: boolean;
  notes: string;
}

export interface FinanceBudgetInput {
  id: string;
  userId?: string;
  category: string;
  monthlyLimitCents: number;
}

export interface ProjectedRecurringBill {
  billId: string;
  accountId: string | null;
  txType: FinanceRecurringType;
  title: string;
  category: string;
  amountCents: number;
  dueDay: number;
  dueDate: string; // YYYY-MM-DD
  monthYm: string; // YYYY-MM
  isHousehold: boolean;
  splitCount: number;
  notes: string;
  isPaid: boolean;
  paidTransactionId: string | null;
  daysUntilDue: number;
  isDueSoon: boolean; // unpaid expense due in 0..3 days
  isOverdue: boolean; // unpaid expense with dueDate < logicalToday
}

export interface AccountBalanceSummary {
  accountId: string;
  name: string;
  accountType: FinanceAccountType;
  initialBalanceCents: number;
  creditLimitCents: number;
  currentBalanceCents: number;
  closingDay: number | null;
  dueDay: number | null;
  isArchived: boolean;
}

export interface MonthlyFinancesSummary {
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  pendingIncomeCents: number;
  pendingExpenseCents: number;
  householdTotalCents: number;
  householdUserShareCents: number;
}

export interface CategoryBudgetProgress {
  category: string;
  label: string;
  limitCents: number;
  spentCents: number;
  remainingCents: number;
  percent: number;
  tone: 'green' | 'cobalt' | 'red';
  isOverBudget: boolean;
}

export function formatBRL(
  cents: number,
  options?: { masked?: boolean; showSign?: boolean }
): string {
  if (options?.masked) {
    return 'R$ ••••';
  }
  const safeCents = Math.round(Number.isFinite(cents) ? cents : 0);
  const absCents = Math.abs(safeCents);
  const reais = Math.floor(absCents / 100);
  const frac = String(absCents % 100).padStart(2, '0');
  const reaisStr = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign =
    safeCents < 0 ? '−' : options?.showSign && safeCents > 0 ? '+' : '';
  return `${sign}R$ ${reaisStr},${frac}`;
}

export function parseMaskedInputToCents(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(parsed, 999_999_999_99);
}

export function formatCentsToMaskedInput(cents: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(cents) ? cents : 0));
  const reais = Math.floor(safe / 100);
  const frac = String(safe % 100).padStart(2, '0');
  const reaisStr = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${reaisStr},${frac}`;
}

export function parseBRLToCents(input: string | number): number {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0;
    return Math.round(input * 100);
  }
  const trimmed = input.trim();
  if (!trimmed) return 0;

  const negative = trimmed.startsWith('-') || trimmed.startsWith('−');
  const cleaned = trimmed.replace(/[R$\s−-]/g, '');
  if (!cleaned) return 0;

  let normalized = cleaned;
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    normalized = cleaned.replace(',', '.');
  } else if (lastDot > -1) {
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return 0;
  const cents = Math.round(num * 100);
  return negative ? -cents : cents;
}

export function splitHouseholdAmountCents(
  amountCents: number,
  splitCount: number
): { perPersonCents: number; sharesCents: number[] } {
  const safeAmount = Math.max(0, Math.round(Number.isFinite(amountCents) ? amountCents : 0));
  const count = Math.max(1, Math.min(20, Math.round(Number.isFinite(splitCount) ? splitCount : 1)));
  const base = Math.floor(safeAmount / count);
  const remainder = safeAmount - base * count;
  const sharesCents: number[] = [];
  for (let i = 0; i < count; i += 1) {
    sharesCents.push(base + (i < remainder ? 1 : 0));
  }
  return {
    perPersonCents: sharesCents[0] ?? safeAmount,
    sharesCents,
  };
}

export function computeAccountBalances(
  accounts: readonly FinanceAccountInput[],
  transactions: readonly FinanceTransactionInput[]
): AccountBalanceSummary[] {
  const deltaByAccount = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.status !== 'paid') continue;
    const prev = deltaByAccount.get(tx.accountId) ?? 0;
    const amount = Math.max(0, Math.round(tx.amountCents));
    if (tx.txType === 'income') {
      deltaByAccount.set(tx.accountId, prev + amount);
    } else if (tx.txType === 'expense') {
      deltaByAccount.set(tx.accountId, prev - amount);
    }
  }

  return accounts.map((acc) => {
    const initial = Math.round(acc.initialBalanceCents);
    const delta = deltaByAccount.get(acc.id) ?? 0;
    return {
      accountId: acc.id,
      name: acc.name,
      accountType: acc.accountType,
      initialBalanceCents: initial,
      creditLimitCents: Math.max(0, Math.round(acc.creditLimitCents)),
      currentBalanceCents: initial + delta,
      closingDay: acc.closingDay,
      dueDay: acc.dueDay,
      isArchived: acc.isArchived,
    };
  });
}

export function computeMonthlyFinancesSummary(
  transactions: readonly FinanceTransactionInput[]
): MonthlyFinancesSummary {
  let incomeCents = 0;
  let expenseCents = 0;
  let pendingIncomeCents = 0;
  let pendingExpenseCents = 0;
  let householdTotalCents = 0;
  let householdUserShareCents = 0;

  for (const tx of transactions) {
    const amt = Math.max(0, Math.round(tx.amountCents));
    if (tx.txType === 'income') {
      if (tx.status === 'paid') incomeCents += amt;
      else pendingIncomeCents += amt;
    } else if (tx.txType === 'expense') {
      if (tx.status === 'paid') expenseCents += amt;
      else pendingExpenseCents += amt;
      if (tx.isHousehold) {
        householdTotalCents += amt;
        householdUserShareCents += splitHouseholdAmountCents(amt, tx.splitCount).perPersonCents;
      }
    }
  }

  return {
    incomeCents,
    expenseCents,
    netCents: incomeCents - expenseCents,
    pendingIncomeCents,
    pendingExpenseCents,
    householdTotalCents,
    householdUserShareCents,
  };
}

export function computeCategoryBudgetProgress(
  budgets: readonly FinanceBudgetInput[],
  transactions: readonly FinanceTransactionInput[]
): CategoryBudgetProgress[] {
  const spentMap = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.txType !== 'expense') continue;
    const cat = normalizeFinanceCategory(tx.category);
    spentMap.set(cat, (spentMap.get(cat) ?? 0) + Math.max(0, Math.round(tx.amountCents)));
  }

  return budgets
    .map((b) => {
      const cat = normalizeFinanceCategory(b.category);
      const limitCents = Math.max(0, Math.round(b.monthlyLimitCents));
      const spentCents = spentMap.get(cat) ?? 0;
      const remainingCents = limitCents - spentCents;
      const percent = limitCents > 0 ? Math.round((spentCents / limitCents) * 100) : spentCents > 0 ? 100 : 0;
      const isOverBudget = limitCents > 0 && spentCents > limitCents;
      const tone: 'green' | 'cobalt' | 'red' = isOverBudget
        ? 'red'
        : percent >= 75
        ? 'cobalt'
        : 'green';
      return {
        category: cat,
        label: getFinanceCategoryLabel(cat),
        limitCents,
        spentCents,
        remainingCents,
        percent,
        tone,
        isOverBudget,
      };
    })
    .sort((a, b) => b.percent - a.percent || a.label.localeCompare(b.label));
}

function diffIsoDays(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}

function listMonthYmsInRange(fromDate: string, toDate: string): string[] {
  const result: string[] = [];
  let [year, month] = fromDate.slice(0, 7).split('-').map(Number);
  const endYm = toDate.slice(0, 7);
  let guard = 0;
  while (guard < 36) {
    const ym = `${year}-${String(month).padStart(2, '0')}`;
    if (ym > endYm) break;
    result.push(ym);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    guard += 1;
  }
  return result;
}

export function projectRecurringBillsForMonth(
  bills: readonly FinanceRecurringBillInput[],
  monthYm: string,
  paidTransactions: readonly FinanceTransactionInput[],
  logicalToday: string
): ProjectedRecurringBill[] {
  const [yearRaw, monthRaw] = monthYm.split('-').map(Number);
  const year = yearRaw || 2027;
  const month = monthRaw || 1;
  const mm = String(month).padStart(2, '0');

  const paidByBill = new Map<string, string>();
  for (const tx of paidTransactions) {
    if (!tx.recurringBillId) continue;
    if (tx.txDate.slice(0, 7) !== monthYm) continue;
    if (tx.status === 'paid') {
      paidByBill.set(tx.recurringBillId, tx.id);
    }
  }

  return bills
    .filter((b) => b.isActive)
    .map((bill) => {
      const clampedDay = clampDayOfMonth(year, month, bill.dueDay);
      const dueDate = `${year}-${mm}-${String(clampedDay).padStart(2, '0')}`;
      const paidTxId = paidByBill.get(bill.id) ?? null;
      const isPaid = paidTxId !== null;
      const daysUntilDue = diffIsoDays(logicalToday, dueDate);
      const isOverdue = !isPaid && bill.txType === 'expense' && dueDate < logicalToday;
      const isDueSoon =
        !isPaid && bill.txType === 'expense' && daysUntilDue >= 0 && daysUntilDue <= 3;

      return {
        billId: bill.id,
        accountId: bill.accountId,
        txType: bill.txType,
        title: bill.title,
        category: bill.category,
        amountCents: Math.max(0, Math.round(bill.amountCents)),
        dueDay: bill.dueDay,
        dueDate,
        monthYm,
        isHousehold: bill.isHousehold,
        splitCount: Math.max(1, Math.round(bill.splitCount)),
        notes: bill.notes,
        isPaid,
        paidTransactionId: paidTxId,
        daysUntilDue,
        isDueSoon,
        isOverdue,
      };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
}

export function projectRecurringBillsForRange(
  bills: readonly FinanceRecurringBillInput[],
  fromDate: string,
  toDate: string,
  paidTransactions: readonly FinanceTransactionInput[],
  logicalToday: string
): ProjectedRecurringBill[] {
  const months = listMonthYmsInRange(fromDate, toDate);
  const out: ProjectedRecurringBill[] = [];
  for (const ym of months) {
    const monthProjected = projectRecurringBillsForMonth(bills, ym, paidTransactions, logicalToday);
    for (const item of monthProjected) {
      if (item.dueDate >= fromDate && item.dueDate <= toDate) {
        out.push(item);
      }
    }
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
}

export function getUpcomingDueBills(
  bills: readonly FinanceRecurringBillInput[],
  paidTransactions: readonly FinanceTransactionInput[],
  logicalToday: string,
  windowDays = 3
): ProjectedRecurringBill[] {
  const toDate = addIsoDays(logicalToday, windowDays);
  return projectRecurringBillsForRange(bills, logicalToday, toDate, paidTransactions, logicalToday).filter(
    (b) => !b.isPaid && b.txType === 'expense'
  );
}
