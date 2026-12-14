import { personColor, personInitial } from "./avatar";
import { collectMemoryPhotos } from "./photos";
import { canDeleteGear, gearBadgeLabel, gearStatus, maxMineQty, mySyncedGear, normalizeGearCategory, packingProgress } from "./gear";
import type { HubState, PublicGearItem, PublicPerson, Recap, TripDoc } from "./hub-types";
import { toPublicNotes } from "./privacy";
import { toPublicRoom } from "./public-room";
import { applySettlements, canSettleTransfer, expenseShares, minCashFlow, netBalances, toTwdCents, type RateTable } from "./settlement";
import { EXPENSE_CATEGORIES, mergeSeededStays, parseStopCategory } from "./trip-data";
import { surpriseOpen } from "./trip-phase";
import type { RoomDoc } from "./types";

export type FxQuote = { eur: number; isk: number; source: "live" | "fallback" | "manual" };

function ratesOf(fx: FxQuote): RateTable {
  return { TWD: 1, EUR: fx.eur, ISK: fx.isk };
}

export function toPerson(nickname: string, avatar: string | null): PublicPerson {
  return { nickname, initial: personInitial(nickname), color: personColor(nickname), avatar };
}

function rankTime(time: string | null | undefined): string {
  if (!time || time === "未定") return "";
  return time;
}

export function toPublicHub(doc: TripDoc, room: RoomDoc, viewerId: string, fx: FxQuote, now = Date.now(), preview = false): HubState {
  const names = new Map(room.participants.map((person) => [person.id, person.nickname]));
  const nickname = (id: string) => names.get(id) ?? "";
  const personOf = (id: string): PublicPerson => toPerson(nickname(id), doc.avatars[id] ?? null);
  const people = room.participants.map((person) => personOf(person.id));
  const viewer = room.participants.find((person) => person.id === viewerId);
  const rates = ratesOf(fx);
  const finale = surpriseOpen(doc.notesUnlocked, now);

  const gear: PublicGearItem[] = doc.gear.map((item) => {
    const category = normalizeGearCategory(String(item.category), item.id);
    const status = gearStatus(item.targetQty, item.claims);
    const mineClaim = item.claims.find((claim) => claim.participantId === viewerId && claim.qty > 0) ?? null;
    return {
      id: item.id,
      name: item.name,
      category,
      targetQty: item.targetQty,
      unit: item.unit,
      note: item.note,
      proposer: item.proposedBy ? nickname(item.proposedBy) : null,
      claimedQty: status.claimedQty,
      shortfall: status.shortfall,
      status: status.status,
      badge: gearBadgeLabel(item.targetQty, item.claims),
      claims: item.claims
        .filter((claim) => claim.qty > 0)
        .map((claim) => ({ nickname: nickname(claim.participantId), qty: claim.qty, packed: claim.packed }))
        .sort((a, b) => a.nickname.localeCompare(b.nickname, "zh-TW")),
      mine: mineClaim ? { qty: mineClaim.qty, packed: mineClaim.packed } : null,
      maxMine: maxMineQty(item.targetQty, item.claims, viewerId),
      canDelete: canDeleteGear(item, viewerId),
    };
  });

  const ready = gear.filter((item) => item.status === "full").length;
  const mine = gear.filter((item) => item.mine).length;
  const packing = doc.packing[viewerId] ?? [];
  const ids = room.participants.map((person) => person.id);
  const rawBalances = netBalances(
    doc.expenses.map((expense) => ({
      amount: expense.amount,
      currency: expense.currency,
      payerId: expense.payerId,
      splitIds: expense.splitIds,
      custom: expense.mode === "custom" ? expense.custom?.map((share) => ({ id: share.participantId, amount: share.amount })) : null,
      settled: expense.settled === true,
    })),
    rates,
    ids,
  );
  const anyOpen = doc.expenses.some((expense) => expense.settled !== true);
  const balances = anyOpen
    ? applySettlements(rawBalances, doc.settlements.map((item) => ({ fromId: item.fromId, toId: item.toId, cents: item.cents })))
    : rawBalances;
  const transfers = minCashFlow(balances).sort((a, b) => b.cents - a.cents || a.from.localeCompare(b.from));
  const items = [...doc.expenses].reverse().map((expense) => ({
    id: expense.id,
    title: expense.title,
    amount: expense.amount,
    currency: expense.currency,
    category: expense.category,
    payer: nickname(expense.payerId),
    mode: expense.mode,
    split: expense.splitIds.map(nickname),
    custom: expense.custom?.map((share) => ({ nickname: nickname(share.participantId), amount: share.amount })) ?? null,
    twdCents: toTwdCents(expense.amount, expense.currency, rates),
    settled: expense.settled === true,
  }));
  const categoryCents = new Map<string, number>();
  const paid = new Map<string, number>();
  const share = new Map<string, number>();
  for (const id of ids) {
    paid.set(id, 0);
    share.set(id, 0);
  }
  for (const expense of doc.expenses) {
    const cents = toTwdCents(expense.amount, expense.currency, rates);
    categoryCents.set(expense.category, (categoryCents.get(expense.category) ?? 0) + cents);
    paid.set(expense.payerId, (paid.get(expense.payerId) ?? 0) + cents);
    const shares = expenseSharesSafe(expense, rates);
    for (const [id, part] of shares) share.set(id, (share.get(id) ?? 0) + part);
  }

  return {
    preview,
    finale,
    me: { ...personOf(viewerId), id: viewerId, isHost: room.hostId !== "" && room.hostId === viewerId },
    people,
    stops: mergeSeededStays([...doc.stops], doc.hiddenSeeds)
      .map((stop) => ({ ...stop, category: parseStopCategory(stop.category) ?? "景點" }))
      .sort((a, b) => a.date.localeCompare(b.date) || rankTime(a.time).localeCompare(rankTime(b.time))),
    gear,
    gearSummary: { total: gear.length, ready, short: gear.length - ready, mine, consensus: gear.length - ready === 0 },
    syncedGear: mySyncedGear(doc.gear, viewerId),
    packing: packing.map((item) => ({ id: item.id, title: item.title, category: item.category, checked: item.checked, custom: item.custom })),
    packingProgress: packingProgress(packing),
    expenses: {
      rates: fx,
      totalCents: items.reduce((sum, item) => sum + item.twdCents, 0),
      meCents: balances.find((row) => row.id === viewerId)?.cents ?? 0,
      items,
      balances: balances.map((row) => ({ nickname: nickname(row.id), cents: row.cents })),
      transfers: transfers.map((row) => ({
        from: nickname(row.from),
        to: nickname(row.to),
        cents: row.cents,
        mine: canSettleTransfer(viewerId, row.from, row.to),
      })),
      categories: EXPENSE_CATEGORIES.map((name) => ({ name, cents: categoryCents.get(name) ?? 0 })).filter((row) => row.cents > 0),
      paid: ids.map((id) => ({ nickname: nickname(id), paid: paid.get(id) ?? 0, share: share.get(id) ?? 0 })),
    },
    memories: [...doc.memories].reverse().map((memory) => ({
      id: memory.id,
      text: memory.text,
      place: memory.place,
      photos: collectMemoryPhotos(memory as typeof memory & { photoDataUrl?: unknown }),
      createdAt: memory.createdAt,
      mine: memory.authorId === viewerId,
      members: memory.memberIds.map(personOf).filter((person) => person.nickname),
    })),
    draws: [...doc.draws].reverse().map((draw) => ({
      id: draw.id,
      topic: draw.topic,
      createdAt: draw.createdAt,
      winner: personOf(draw.winnerId),
      members: draw.memberIds.map(personOf).filter((person) => person.nickname),
    })),
    notes: toPublicNotes(doc.notes, finale, viewerId, names),
  };
}

function expenseSharesSafe(expense: TripDoc["expenses"][number], rates: RateTable) {
  return expenseShares(
    {
      amount: expense.amount,
      currency: expense.currency,
      payerId: expense.payerId,
      splitIds: expense.splitIds,
      custom: expense.mode === "custom" ? expense.custom?.map((share) => ({ id: share.participantId, amount: share.amount })) : null,
    },
    rates,
  );
}

export function toRecap(doc: TripDoc, room: RoomDoc, viewerId: string, fx: FxQuote, now = Date.now()): Recap {
  const view = toPublicHub(doc, room, viewerId, fx, now);
  const rates = ratesOf(fx);
  let topExpense: Recap["spend"]["topExpense"] = null;
  const categoryTotals = new Map<string, number>();
  for (const expense of doc.expenses) {
    const cents = toTwdCents(expense.amount, expense.currency, rates);
    if (!topExpense || cents > topExpense.cents) topExpense = { title: expense.title, cents };
    categoryTotals.set(expense.category, (categoryTotals.get(expense.category) ?? 0) + cents);
  }
  let topCategory: Recap["spend"]["topCategory"] = null;
  for (const name of EXPENSE_CATEGORIES) {
    const cents = categoryTotals.get(name) ?? 0;
    if (cents > 0 && (!topCategory || cents > topCategory.cents)) topCategory = { name, cents };
  }
  const open = view.finale;
  return {
    open,
    days: 17,
    places: "芬蘭羅瓦涅米、赫爾辛基 · 冰島雷克雅維克",
    spend: { totalCents: view.expenses.totalCents, topExpense, topCategory },
    memories: open ? view.memories.slice(0, 6).map((memory) => ({ text: memory.text, place: memory.place, photos: memory.photos.slice(0, 1), members: memory.members.map((person) => person.nickname) })) : [],
    gifts: open ? toPublicRoom(room, viewerId).board : null,
    groupLetters: open ? view.notes.groupLetters : null,
    notes: open ? view.notes.received : null,
  };
}
