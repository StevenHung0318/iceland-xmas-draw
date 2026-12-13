import assert from "node:assert/strict";
import test from "node:test";

import {
  applySettlements,
  canSettleTransfer,
  FALLBACK_TWD_PER_UNIT,
  minCashFlow,
  netBalances,
  splitCents,
  toTwdCents,
  type Balance,
  type Transfer,
} from "./settlement";

function settled(balances: Balance[], transfers: Transfer[]): number[] {
  const nets = new Map(balances.map((row) => [row.id, row.cents]));
  for (const transfer of transfers) {
    nets.set(transfer.from, (nets.get(transfer.from) ?? 0) + transfer.cents);
    nets.set(transfer.to, (nets.get(transfer.to) ?? 0) - transfer.cents);
  }
  return [...nets.values()];
}

test("cents split keeps the total and gives leftover cents to earlier people", () => {
  const shares = splitCents(1000, ["a", "b", "c"]);
  assert.deepEqual([...shares.values()], [334, 333, 333]);
  assert.equal([...shares.values()].reduce((sum, value) => sum + value, 0), 1000);
});

test("currency conversion rounds to the nearest cent", () => {
  assert.equal(toTwdCents(1, "EUR", FALLBACK_TWD_PER_UNIT), 3500);
  assert.equal(toTwdCents(1000, "ISK", FALLBACK_TWD_PER_UNIT), 23500);
  assert.equal(toTwdCents(1, "EUR", { TWD: 1, EUR: 35.555, ISK: 0.235 }), 3556);
});

test("a payer outside the split is credited the whole amount", () => {
  const balances = netBalances(
    [{ amount: 100, currency: "TWD", payerId: "a", splitIds: ["b", "c"] }],
    FALLBACK_TWD_PER_UNIT,
    ["a", "b", "c"],
  );
  assert.deepEqual(balances, [
    { id: "a", cents: 10000 },
    { id: "b", cents: -5000 },
    { id: "c", cents: -5000 },
  ]);
  const transfers = minCashFlow(balances);
  assert.equal(transfers.length, 2);
  assert.deepEqual(settled(balances, transfers), [0, 0, 0]);
});

test("minimum transfers settle two separate pairs in two payments", () => {
  const balances: Balance[] = [
    { id: "a", cents: 500 },
    { id: "b", cents: -500 },
    { id: "c", cents: 300 },
    { id: "d", cents: -300 },
  ];
  const transfers = minCashFlow(balances);
  assert.equal(transfers.length, 2);
  assert.deepEqual(settled(balances, transfers), [0, 0, 0, 0]);
});

test("minimum transfers do not route across independent debts", () => {
  const balances: Balance[] = [
    { id: "a", cents: 1000 },
    { id: "b", cents: 600 },
    { id: "c", cents: -500 },
    { id: "d", cents: -500 },
    { id: "e", cents: -600 },
  ];
  const transfers = minCashFlow(balances);
  assert.equal(transfers.length, 3);
  assert.deepEqual(settled(balances, transfers), [0, 0, 0, 0, 0]);
});

test("only the two people on a transfer can mark it settled", () => {
  assert.equal(canSettleTransfer("a", "a", "b"), true);
  assert.equal(canSettleTransfer("b", "a", "b"), true);
  assert.equal(canSettleTransfer("c", "a", "b"), false);
});

test("custom shares and a settle-up payment update the nets", () => {
  const balances = netBalances(
    [{ amount: 100, currency: "TWD", payerId: "a", splitIds: ["b", "c"], custom: [{ id: "b", amount: 60 }, { id: "c", amount: 40 }] }],
    FALLBACK_TWD_PER_UNIT,
    ["a", "b", "c"],
  );
  assert.deepEqual(balances.map((row) => row.cents), [10000, -6000, -4000]);
  const after = applySettlements(balances, [{ fromId: "b", toId: "a", cents: 6000 }]);
  assert.deepEqual(after.map((row) => row.cents), [4000, 0, -4000]);
  const transfers = minCashFlow(after);
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0]?.from, "c");
  assert.equal(transfers[0]?.to, "a");
  assert.deepEqual(settled(after, transfers), [0, 0, 0]);
});

test("a settled expense drops out of who owes whom and a missing flag stays open", () => {
  const balances = netBalances(
    [
      { amount: 100, currency: "TWD", payerId: "a", splitIds: ["a", "b"], settled: true },
      { amount: 40, currency: "TWD", payerId: "b", splitIds: ["a", "b"] },
    ],
    FALLBACK_TWD_PER_UNIT,
    ["a", "b"],
  );
  assert.deepEqual(balances.map((row) => row.cents), [-2000, 2000]);
  const open = netBalances(
    [{ amount: 10, currency: "TWD", payerId: "a", splitIds: ["a", "b"] }],
    FALLBACK_TWD_PER_UNIT,
    ["a", "b"],
  );
  assert.deepEqual(open.map((row) => row.cents), [500, -500]);
});

test("partial multi-currency nets round and still clear to zero", () => {
  const balances = netBalances(
    [
      { amount: 10, currency: "TWD", payerId: "a", splitIds: ["a", "b", "c"] },
      { amount: 2, currency: "EUR", payerId: "b", splitIds: ["b", "c"] },
    ],
    FALLBACK_TWD_PER_UNIT,
    ["a", "b", "c"],
  );
  assert.equal(balances.reduce((sum, row) => sum + row.cents, 0), 0);
  const transfers = minCashFlow(balances);
  assert.ok(transfers.length <= 2);
  assert.deepEqual(settled(balances, transfers), [0, 0, 0]);
});
