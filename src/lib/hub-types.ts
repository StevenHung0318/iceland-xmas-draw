import type { GearCategory, GearStatus, GearSummary, PackCategory, SyncedGear, GearItem, PackItem } from "./gear";
import type { Currency } from "./settlement";
import type { ExpenseCategory } from "./trip-data";

export type PublicPerson = {
  nickname: string;
  initial: string;
  color: string;
  avatar: string | null;
};

export type PublicNotes = {
  open: boolean;
  writtenCount: number;
  groupDraft: string;
  drafts: { to: string; body: string }[];
  groupLetters: { from: string; body: string }[] | null;
  received: { from: string; body: string }[] | null;
};

export type PublicGearClaim = { nickname: string; qty: number; packed: boolean };

export type PublicGearItem = {
  id: string;
  name: string;
  category: GearCategory;
  targetQty: number;
  unit: string | null;
  note: string | null;
  proposer: string | null;
  claimedQty: number;
  shortfall: number;
  status: GearStatus;
  badge: string;
  claims: PublicGearClaim[];
  mine: { qty: number; packed: boolean } | null;
  maxMine: number;
  canDelete: boolean;
};

export type PublicPackItem = {
  id: string;
  title: string;
  category: PackCategory;
  checked: boolean;
  custom: boolean;
};

export type PublicExpense = {
  id: string;
  title: string;
  amount: number;
  currency: Currency;
  category: ExpenseCategory;
  payer: string;
  mode: "equal" | "custom";
  split: string[];
  custom: { nickname: string; amount: number }[] | null;
  twdCents: number;
  settled: boolean;
};

export type PublicMemory = {
  id: string;
  text: string;
  place: string | null;
  photos: string[];
  createdAt: string;
  mine: boolean;
  members: PublicPerson[];
};

export type PublicDraw = {
  id: string;
  topic: string;
  createdAt: string;
  winner: PublicPerson;
  members: PublicPerson[];
};

export type HubState = {
  preview: boolean;
  finale: boolean;
  me: PublicPerson & { id: string; isHost: boolean };
  people: PublicPerson[];
  stops: { id: string; date: string; title: string; time: string | null; note: string | null; category: string; address?: string | null }[];
  /** True when a previous itinerary can be restored. Absent on older responses. */
  itineraryUndo?: boolean;
  gear: PublicGearItem[];
  gearSummary: GearSummary;
  syncedGear: SyncedGear[];
  packing: PublicPackItem[];
  packingProgress: { done: number; total: number };
  expenses: {
    rates: { eur: number; isk: number; source: "live" | "fallback" | "manual" };
    totalCents: number;
    meCents: number;
    items: PublicExpense[];
    balances: { nickname: string; cents: number }[];
    transfers: { from: string; to: string; cents: number; mine: boolean }[];
    categories: { name: string; cents: number }[];
    paid: { nickname: string; paid: number; share: number }[];
  };
  memories: PublicMemory[];
  draws: PublicDraw[];
  notes: PublicNotes;
};

export type Recap = {
  open: boolean;
  days: number;
  places: string;
  spend: {
    totalCents: number;
    topExpense: { title: string; cents: number } | null;
    topCategory: { name: string; cents: number } | null;
  };
  memories: { text: string; place: string | null; photos: string[]; members: string[] }[];
  gifts: { giver: string; receiver: string; zhuyin: string; hint: string; answer: string | null }[] | null;
  groupLetters: { from: string; body: string }[] | null;
  notes: { from: string; body: string }[] | null;
};

export type Stop = {
  id: string;
  date: string;
  title: string;
  time: string | null;
  note: string | null;
  category: string;
  /** Street address for a stay. Absent on documents saved before import. */
  address?: string | null;
};

export type Expense = {
  id: string;
  title: string;
  amount: number;
  currency: Currency;
  category: ExpenseCategory;
  payerId: string;
  mode: "equal" | "custom";
  splitIds: string[];
  custom: { participantId: string; amount: number }[] | null;
  createdAt: string;
  /** Absent on documents saved before per-expense settlement. Treat as false. */
  settled?: boolean;
};

export type Settlement = {
  id: string;
  fromId: string;
  toId: string;
  cents: number;
  createdAt: string;
};

export type Memory = {
  id: string;
  authorId: string;
  memberIds: string[];
  text: string;
  place: string | null;
  photos: string[];
  createdAt: string;
};

export type Draw = {
  id: string;
  topic: string;
  memberIds: string[];
  winnerId: string;
  createdAt: string;
};

export type Note = {
  id: string;
  fromId: string;
  toId: string | null;
  body: string;
  updatedAt: string;
};

export type TripDoc = {
  version: number;
  stops: Stop[];
  gear: GearItem[];
  packing: Record<string, PackItem[]>;
  expenses: Expense[];
  settlements: Settlement[];
  memories: Memory[];
  draws: Draw[];
  avatars: Record<string, string>;
  notesUnlocked: boolean;
  notes: Note[];
  fxOverride: { eur: number; isk: number } | null;
  /** Seeded stops the group removed. Absent on older documents. */
  hiddenSeeds?: string[];
};
