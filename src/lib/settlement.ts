export type Currency = "EUR" | "ISK" | "TWD";

export const CURRENCIES: Currency[] = ["EUR", "ISK", "TWD"];

export const FALLBACK_TWD_PER_UNIT: Record<Currency, number> = {
  TWD: 1,
  EUR: 35,
  ISK: 0.235,
};

export type RateTable = Record<Currency, number>;

export type ShareExpense = {
  amount: number;
  currency: Currency;
  payerId: string;
  splitIds: string[];
  /** Exact shares in the expense currency. When set, they replace the equal split. */
  custom?: { id: string; amount: number }[] | null;
  /** On-the-spot payoff. Missing means still open, so older documents stay valid. */
  settled?: boolean;
};

export type SettlementPay = { fromId: string; toId: string; cents: number };

/** A person can record a payoff only when they are one of the two sides. */
export function canSettleTransfer(viewerId: string, fromId: string, toId: string): boolean {
  return viewerId === fromId || viewerId === toId;
}

export type Balance = { id: string; cents: number };
export type Transfer = { from: string; to: string; cents: number };

export function isCurrency(value: string): value is Currency {
  return value === "EUR" || value === "ISK" || value === "TWD";
}

export function toTwdCents(amount: number, currency: Currency, rates: RateTable): number {
  return Math.round(amount * rates[currency] * 100);
}

/** Split integer cents. Leftover cents go to the earliest ids so the shares sum to the total. */
export function splitCents(totalCents: number, splitIds: string[]): Map<string, number> {
  if (splitIds.length === 0) throw new Error("empty split");
  const base = Math.trunc(totalCents / splitIds.length);
  let remainder = totalCents - base * splitIds.length;
  const shares = new Map<string, number>();
  for (const id of splitIds) {
    const extra = remainder > 0 ? 1 : 0;
    if (extra) remainder -= 1;
    shares.set(id, (shares.get(id) ?? 0) + base + extra);
  }
  return shares;
}

/** Shares in TWD cents. Custom amounts are converted, then adjusted so they sum to the total. */
export function expenseShares(expense: ShareExpense, rates: RateTable): Map<string, number> {
  const total = toTwdCents(expense.amount, expense.currency, rates);
  if (expense.custom && expense.custom.length > 0) {
    const rows = expense.custom.map((share) => ({ id: share.id, cents: toTwdCents(share.amount, expense.currency, rates) }));
    const sum = rows.reduce((acc, row) => acc + row.cents, 0);
    if (rows.length > 0 && sum !== total) rows[0].cents += total - sum;
    const shares = new Map<string, number>();
    for (const row of rows) shares.set(row.id, (shares.get(row.id) ?? 0) + Math.max(0, row.cents));
    return shares;
  }
  return splitCents(total, expense.splitIds);
}

export function netBalances(expenses: ShareExpense[], rates: RateTable, people: string[]): Balance[] {
  const nets = new Map<string, number>();
  for (const id of people) nets.set(id, 0);
  for (const expense of expenses) {
    if (expense.settled) continue;
    const cents = toTwdCents(expense.amount, expense.currency, rates);
    const shares = expenseShares(expense, rates);
    nets.set(expense.payerId, (nets.get(expense.payerId) ?? 0) + cents);
    for (const [id, share] of shares) nets.set(id, (nets.get(id) ?? 0) - share);
  }
  return people.map((id) => ({ id, cents: nets.get(id) ?? 0 }));
}

/** A recorded payoff: the payer's debt shrinks and the receiver is owed less. */
export function applySettlements(balances: Balance[], payments: SettlementPay[]): Balance[] {
  const nets = new Map(balances.map((row) => [row.id, row.cents]));
  for (const payment of payments) {
    nets.set(payment.fromId, (nets.get(payment.fromId) ?? 0) + payment.cents);
    nets.set(payment.toId, (nets.get(payment.toId) ?? 0) - payment.cents);
  }
  return balances.map((row) => ({ id: row.id, cents: nets.get(row.id) ?? 0 }));
}

/**
 * Fewest debtor-to-creditor transfers that settle the nets.
 * Five people is small enough to search the pairings.
 */
export function minCashFlow(balances: Balance[]): Transfer[] {
  const people = balances.filter((row) => row.cents !== 0).map((row) => ({ id: row.id, cents: row.cents }));
  if (people.length < 2) return [];

  let best: Transfer[] | null = null;

  function dfs(path: Transfer[]) {
    if (best && path.length >= best.length) return;
    const start = people.findIndex((person) => person.cents !== 0);
    if (start === -1) {
      best = path.slice();
      return;
    }
    const current = people[start];
    const seen = new Set<number>();
    for (let index = start + 1; index < people.length; index += 1) {
      const other = people[index];
      if (other.cents === 0 || current.cents * other.cents >= 0) continue;
      if (seen.has(other.cents)) continue;
      seen.add(other.cents);
      const amount = Math.min(Math.abs(current.cents), Math.abs(other.cents));
      const exact = Math.abs(current.cents) === Math.abs(other.cents);
      const from = current.cents < 0 ? current : other;
      const to = current.cents < 0 ? other : current;
      const fromCents = from.cents;
      const toCents = to.cents;
      from.cents += amount;
      to.cents -= amount;
      path.push({ from: from.id, to: to.id, cents: amount });
      dfs(path);
      path.pop();
      from.cents = fromCents;
      to.cents = toCents;
      if (exact) break;
    }
  }

  dfs([]);
  return best ?? [];
}

export function formatTwd(cents: number): string {
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const body = whole.toLocaleString("en-US");
  const text = frac === 0 ? body : `${body}.${String(frac).padStart(2, "0")}`;
  return `NT$ ${text}`;
}

export function formatBalance(cents: number): string {
  if (cents > 0) return `+${formatTwd(cents)}`;
  if (cents < 0) return `−${formatTwd(cents)}`;
  return formatTwd(0);
}
