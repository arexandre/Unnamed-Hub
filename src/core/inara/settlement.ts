export type HouseExpenseType = 'collective' | 'individual';
export type HouseExpenseStatus = 'pending' | 'settled';

export interface SettlementMember {
  userId: string;
  displayName: string;
}

export interface SettlementExpenseInput {
  id: string;
  description: string;
  amountCents: number;
  expenseType: HouseExpenseType;
  paidByUserId: string;
  beneficiaryUserId?: string | null;
  status: HouseExpenseStatus;
}

export interface MemberBalanceSummary {
  userId: string;
  displayName: string;
  paidCents: number;
  shareCents: number;
  netCents: number;
}

export interface SettlementTransfer {
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  amountCents: number;
}

export interface HouseSettlementPlan {
  totalPendingCents: number;
  collectivePendingCents: number;
  individualPendingCents: number;
  balances: MemberBalanceSummary[];
  transfers: SettlementTransfer[];
}

export function parseCurrencyToCents(raw: string | number): number {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return Math.round(raw * 100);
  }
  const cleaned = String(raw ?? '')
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned) return 0;

  // Handle Brazilian format ("1.250,50" or "45,90") vs dot-decimal ("120.50")
  let normalized = cleaned;
  if (cleaned.includes(',')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed * 100);
}

export function formatCentsToBrl(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  const reais = Math.floor(abs / 100);
  const centavos = String(abs % 100).padStart(2, '0');
  const reaisFormatted = reais.toLocaleString('pt-BR');
  return `${sign}R$ ${reaisFormatted},${centavos}`;
}

export function computeHouseSettlement(input: {
  members: readonly SettlementMember[];
  expenses: readonly SettlementExpenseInput[];
}): HouseSettlementPlan {
  const activeMembers = [...input.members].sort((a, b) =>
    a.userId.localeCompare(b.userId)
  );
  const memberMap = new Map<string, MemberBalanceSummary>();

  for (const m of activeMembers) {
    memberMap.set(m.userId, {
      userId: m.userId,
      displayName: m.displayName,
      paidCents: 0,
      shareCents: 0,
      netCents: 0,
    });
  }

  let totalPendingCents = 0;
  let collectivePendingCents = 0;
  let individualPendingCents = 0;

  for (const exp of input.expenses) {
    if (exp.status !== 'pending') continue;
    const amount = Math.round(Number(exp.amountCents) || 0);
    if (amount <= 0) continue;

    if (!memberMap.has(exp.paidByUserId)) {
      memberMap.set(exp.paidByUserId, {
        userId: exp.paidByUserId,
        displayName: exp.paidByUserId,
        paidCents: 0,
        shareCents: 0,
        netCents: 0,
      });
    }

    const payer = memberMap.get(exp.paidByUserId)!;
    payer.paidCents += amount;
    totalPendingCents += amount;

    if (exp.expenseType === 'collective') {
      collectivePendingCents += amount;
      const participants = activeMembers.length > 0 ? activeMembers : [payer];
      const count = participants.length;
      const baseShare = Math.floor(amount / count);
      const remainder = amount % count;

      for (let i = 0; i < count; i += 1) {
        const participant = memberMap.get(participants[i].userId)!;
        const extra = i < remainder ? 1 : 0;
        participant.shareCents += baseShare + extra;
      }
    } else {
      individualPendingCents += amount;
      const beneficiaryId = exp.beneficiaryUserId || exp.paidByUserId;
      if (!memberMap.has(beneficiaryId)) {
        memberMap.set(beneficiaryId, {
          userId: beneficiaryId,
          displayName: beneficiaryId,
          paidCents: 0,
          shareCents: 0,
          netCents: 0,
        });
      }
      const beneficiary = memberMap.get(beneficiaryId)!;
      beneficiary.shareCents += amount;
    }
  }

  const balances = Array.from(memberMap.values()).map((b) => ({
    ...b,
    netCents: b.paidCents - b.shareCents,
  }));

  const debtors = balances
    .filter((b) => b.netCents < 0)
    .map((b) => ({ ...b, remaining: -b.netCents }))
    .sort((a, b) => b.remaining - a.remaining);

  const creditors = balances
    .filter((b) => b.netCents > 0)
    .map((b) => ({ ...b, remaining: b.netCents }))
    .sort((a, b) => b.remaining - a.remaining);

  const transfers: SettlementTransfer[] = [];
  let di = 0;
  let ci = 0;

  while (di < debtors.length && ci < creditors.length) {
    const debtor = debtors[di];
    const creditor = creditors[ci];
    const transferAmount = Math.min(debtor.remaining, creditor.remaining);

    if (transferAmount > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        fromName: debtor.displayName,
        toUserId: creditor.userId,
        toName: creditor.displayName,
        amountCents: transferAmount,
      });
    }

    debtor.remaining -= transferAmount;
    creditor.remaining -= transferAmount;

    if (debtor.remaining <= 0) di += 1;
    if (creditor.remaining <= 0) ci += 1;
  }

  balances.sort((a, b) => b.netCents - a.netCents);

  return {
    totalPendingCents,
    collectivePendingCents,
    individualPendingCents,
    balances,
    transfers,
  };
}
