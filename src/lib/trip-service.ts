import { randomUUID } from "node:crypto";

import { pickWinnerId } from "./draw";

import { isAvatarData, isMemoryPhoto } from "./avatar";
import { collectMemoryPhotos } from "./photos";
import { readEventPid } from "./event-session";
import { ensureEvent } from "./event";
import { AppError } from "./errors";
import { imageBytes, readImportImages } from "./import-images";
import { getLiveFx } from "./fx";
import {
  applyGearEdit,
  canDeleteGear,
  isGearCategory,
  isPackCategory,
  normalizeGearCategory,
  setMyClaim,
  setMyPacked,
  type PackItem,
} from "./gear";
import { toPublicHub, toRecap, type FxQuote } from "./hub-public";
import type { Draw, Expense, HubState, Memory, Note, Recap, Stop, TripDoc } from "./hub-types";
import { isPreviewMode } from "./keys";
import { renameMe } from "./service";
import { getStore } from "./store";
import { canSettleTransfer, isCurrency } from "./settlement";
import {
  IMPORT_RATE_KEY,
  QUOTA_MESSAGE,
  RETRY_MESSAGE,
  DUPLICATE_TIME_MESSAGE,
  buildImportedTrip,
  diffImportDays,
  hasTimeClash,
  importBlockReason,
  isQuotaError,
  nextImportHits,
  parseImportSelection,
  UNSET_TIME,
  visibleStops,
  type ImportRateDoc,
} from "./itinerary-import";
import { isExpenseCategory, parseStopCategory, SEEDED_STAYS, TRIP_DATE_SET, uniqueTripDates } from "./trip-data";
import { surpriseOpen } from "./trip-phase";
import type { Participant, RoomDoc } from "./types";
import { optionalText, requireText, sameName } from "./validate";

const TRIP_KEY = "santa:trip";

function blankTrip(): TripDoc {
  return {
    version: 1,
    stops: [],
    gear: [],
    packing: {},
    expenses: [],
    settlements: [],
    memories: [],
    draws: [],
    avatars: {},
    notesUnlocked: false,
    notes: [],
    fxOverride: null,
  };
}

function normalize(doc: TripDoc): TripDoc {
  const loose = doc as TripDoc & { quotes?: unknown; oscarVotes?: unknown; oscarRevealed?: unknown };
  loose.gear = (loose.gear ?? []).map((item) => ({
    ...item,
    category: normalizeGearCategory(String(item.category), item.id),
    claims: item.claims ?? [],
  }));
  loose.stops = (loose.stops ?? []).map((stop) => {
    const address = typeof stop.address === "string" ? stop.address.trim() : "";
    const next: Stop = {
      ...stop,
      category: parseStopCategory(stop.category) ?? "景點",
    };
    if (address) next.address = address;
    else delete next.address;
    return next;
  });
  loose.packing ??= {};
  loose.expenses = (loose.expenses ?? []).map((expense) => ({
    ...expense,
    mode: expense.mode === "custom" ? "custom" : "equal",
    custom: expense.custom ?? null,
    splitIds: expense.splitIds ?? [],
    settled: expense.settled === true,
  }));
  loose.settlements ??= [];
  loose.memories = (loose.memories ?? []).map((memory) => {
    const legacy = memory as typeof memory & { photoDataUrl?: unknown };
    return { ...memory, photos: collectMemoryPhotos(legacy) };
  });
  loose.draws ??= [];
  loose.avatars ??= {};
  loose.notes ??= [];
  loose.notesUnlocked = Boolean(loose.notesUnlocked);
  loose.hiddenSeeds = Array.isArray(loose.hiddenSeeds) ? loose.hiddenSeeds.filter((id) => typeof id === "string") : [];
  if (loose.fxOverride === undefined) loose.fxOverride = null;
  return loose;
}

export function mutateTripDocument(fn: (doc: TripDoc) => TripDoc): Promise<TripDoc> {
  return mutateTrip(fn);
}

async function mutateTrip(fn: (doc: TripDoc) => TripDoc): Promise<TripDoc> {
  const store = getStore();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const current = await store.getBlob<TripDoc>(TRIP_KEY);
    if (!current) {
      const created = fn(blankTrip());
      created.version = 1;
      try {
        await store.insertBlob(TRIP_KEY, created);
        return created;
      } catch (error) {
        if (error instanceof AppError && error.status === 409) continue;
        throw error;
      }
    }
    const next = fn(normalize(structuredClone(current)));
    next.version = current.version + 1;
    if (await store.replaceBlob(TRIP_KEY, next, current.version)) return next;
  }
  throw new AppError("剛剛有人同時操作，請再試一次", 409);
}

async function readTrip(): Promise<TripDoc> {
  const stored = await getStore().getBlob<TripDoc>(TRIP_KEY);
  return stored ? normalize(stored) : blankTrip();
}

async function context(): Promise<{ room: RoomDoc; person: Participant }> {
  const pid = await readEventPid();
  const room = await ensureEvent();
  const person = pid ? room.participants.find((entry) => entry.id === pid) : undefined;
  if (!person) throw new AppError("請先登入", 401);
  return { room, person };
}

async function resolveFx(doc: TripDoc): Promise<FxQuote> {
  if (doc.fxOverride) return { eur: doc.fxOverride.eur, isk: doc.fxOverride.isk, source: "manual" };
  return getLiveFx();
}

async function publish(doc: TripDoc, room: RoomDoc, viewerId: string): Promise<HubState> {
  return toPublicHub(normalize(doc), room, viewerId, await resolveFx(doc), Date.now(), isPreviewMode());
}

function requireInt(input: unknown, min: number, max: number, message: string): number {
  const value = typeof input === "number" ? input : typeof input === "string" ? Number(input) : Number.NaN;
  if (!Number.isInteger(value) || value < min || value > max) throw new AppError(message, 400);
  return value;
}

function shareAmount(input: unknown): number {
  if (input == null || input === "") return 0;
  const value = typeof input === "number" ? input : typeof input === "string" ? Number(input) : Number.NaN;
  if (!Number.isFinite(value) || value < 0 || value > 10_000_000) throw new AppError("請填金額", 400);
  const cents = Math.round(value * 100);
  if (Math.abs(cents / 100 - value) > 0.001) throw new AppError("金額最多兩位小數", 400);
  return cents / 100;
}

function requireAmount(input: unknown): number {
  const value = typeof input === "number" ? input : typeof input === "string" ? Number(input) : Number.NaN;
  if (!Number.isFinite(value) || value <= 0 || value > 10_000_000) throw new AppError("請填金額", 400);
  const cents = Math.round(value * 100);
  if (Math.abs(cents / 100 - value) > 0.001) throw new AppError("金額最多兩位小數", 400);
  return cents / 100;
}

function requireRate(input: unknown, min: number, max: number): number {
  const value = typeof input === "number" ? input : typeof input === "string" ? Number(input) : Number.NaN;
  if (!Number.isFinite(value) || value < min || value > max) throw new AppError("匯率不太合理", 400);
  return Math.round(value * 1000) / 1000;
}

function stopAddress(input: unknown): { address?: string } {
  const address = optionalText(input, 80, "地址請在 80 字以內");
  return address ? { address } : {};
}

function requireClock(input: unknown, required: boolean): string | null {
  if (input === UNSET_TIME) return UNSET_TIME;
  if (input == null || input === "") {
    if (required) throw new AppError("請選時間", 400);
    return null;
  }
  const pattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (typeof input !== "string" || !pattern.test(input)) throw new AppError("請選時間", 400);
  return input;
}

function clockFor(input: unknown, category: string): string | null {
  if (category !== "住宿") return requireClock(input, true);
  if (typeof input !== "string" || input === "" || input === UNSET_TIME) return null;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(input) ? input : null;
}

function requireTripDate(input: unknown): string {
  if (typeof input !== "string" || !TRIP_DATE_SET.has(input)) throw new AppError("日期不在行程裡", 400);
  return input;
}

function requireStopCategory(input: unknown): string {
  const category = parseStopCategory(input);
  if (!category) throw new AppError("請選分類", 400);
  return category;
}

function idByName(room: RoomDoc, input: unknown): string {
  if (typeof input !== "string") throw new AppError("找不到這位團員", 400);
  const found = room.participants.find((person) => sameName(person.nickname, input));
  if (!found) throw new AppError("找不到這位團員", 400);
  return found.id;
}

function idsByNames(room: RoomDoc, input: unknown, empty = "請選擇分攤的人"): string[] {
  if (!Array.isArray(input) || input.length === 0) throw new AppError(empty, 400);
  const ids = input.map((name) => idByName(room, name));
  if (new Set(ids).size !== ids.length) throw new AppError("請選擇分攤的人", 400);
  const order = new Map(room.participants.map((person, index) => [person.id, index]));
  return ids.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
}

function packingOf(doc: TripDoc, participantId: string): PackItem[] {
  if (!doc.packing[participantId]) doc.packing[participantId] = [];
  return doc.packing[participantId];
}

function expenseFrom(room: RoomDoc, body: Record<string, unknown>, createdAt: string, id: string): Expense {
  if (typeof body.currency !== "string" || !isCurrency(body.currency)) throw new AppError("請選幣別", 400);
  const category = typeof body.category === "string" && isExpenseCategory(body.category) ? body.category : "其他";
  const amount = requireAmount(body.amount);
  const mode = body.mode === "custom" ? "custom" : "equal";
  const payerId = idByName(room, body.payer);
  if (mode === "custom") {
    if (!Array.isArray(body.custom) || body.custom.length === 0) throw new AppError("請填每人金額", 400);
    const custom = body.custom.map((share) => {
      if (!share || typeof share !== "object") throw new AppError("請填每人金額", 400);
      const row = share as { nickname?: unknown; amount?: unknown };
      return { participantId: idByName(room, row.nickname), amount: shareAmount(row.amount) };
    });
    const sum = Math.round(custom.reduce((total, share) => total + share.amount, 0) * 100);
    if (Math.abs(sum - Math.round(amount * 100)) > 1) throw new AppError("每人金額要加總等於這一筆", 400);
    return {
      id,
      title: requireText(body.title, 1, 24, "請填項目"),
      amount,
      currency: body.currency,
      category,
      payerId,
      mode,
      splitIds: custom.map((share) => share.participantId),
      custom,
      createdAt,
    };
  }
  return {
    id,
    title: requireText(body.title, 1, 24, "請填項目"),
    amount,
    currency: body.currency,
    category,
    payerId,
    mode,
    splitIds: idsByNames(room, body.split),
    custom: null,
    createdAt,
  };
}

function requirePhotos(input: unknown): string[] {
  if (input == null) return [];
  if (!Array.isArray(input) || input.length > 6) throw new AppError("最多 6 張照片", 400);
  return input.map((item) => {
    if (typeof item !== "string" || !isMemoryPhoto(item)) throw new AppError("照片無法使用", 400);
    return item;
  });
}

export async function resetTripForTests(): Promise<void> {
  if (process.env.ALLOW_EVENT_RESET !== "1") throw new AppError("找不到", 404);
  await mutateTrip(() => blankTrip());
}

export async function getHub(): Promise<HubState> {
  const { room, person } = await context();
  return publish(await readTrip(), room, person.id);
}

export async function getRecap(): Promise<Recap> {
  const { room, person } = await context();
  const doc = await readTrip();
  return toRecap(doc, room, person.id, await resolveFx(doc));
}

export async function postStop(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    if (trip.stops.length >= 200) throw new AppError("行程太長了", 400);
    const category = requireStopCategory(body.category);
    const date = requireTripDate(body.date);
    const time = clockFor(body.time, category);
    if (hasTimeClash(visibleStops(trip), { date, category, time })) throw new AppError(DUPLICATE_TIME_MESSAGE, 400);
    trip.stops.push({
      id: randomUUID(),
      date,
      title: requireText(body.title, 1, 60, "請填名稱"),
      time,
      note: optionalText(body.note, 80, "備註請在 80 字以內"),
      category,
      ...stopAddress(body.address),
    });
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function patchStop(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    let stop = trip.stops.find((item) => item.id === body.id);
    const seed = SEEDED_STAYS.find((item) => item.id === body.id);
    if (!stop && seed && !(trip.hiddenSeeds ?? []).includes(seed.id)) {
      stop = { id: seed.id, date: seed.date, title: seed.title, time: seed.time, note: seed.note, category: seed.category };
      trip.stops.push(stop);
    }
    if (!stop) throw new AppError("找不到這個行程", 404);
    stop.title = requireText(body.title, 1, 60, "請填名稱");
    stop.category = requireStopCategory(body.category);
    stop.time = clockFor(body.time, stop.category);
    if (hasTimeClash(visibleStops(trip), { id: stop.id, date: stop.date, category: stop.category, time: stop.time })) {
      throw new AppError(DUPLICATE_TIME_MESSAGE, 400);
    }
    stop.note = optionalText(body.note, 80, "備註請在 80 字以內");
    const address = optionalText(body.address, 80, "地址請在 80 字以內");
    if (address) stop.address = address;
    else delete stop.address;
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function deleteStop(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    const id = typeof body.id === "string" ? body.id : "";
    const seeded = SEEDED_STAYS.some((stay) => stay.id === id);
    const before = trip.stops.length;
    trip.stops = trip.stops.filter((item) => item.id !== id);
    if (seeded) {
      trip.hiddenSeeds = [...new Set([...(trip.hiddenSeeds ?? []), id])];
      return trip;
    }
    if (trip.stops.length === before) throw new AppError("找不到這個行程", 404);
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function postGear(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    if (body.op === "claim") {
      const item = trip.gear.find((entry) => entry.id === body.id);
      if (!item) throw new AppError("找不到這個項目", 404);
      trip.gear[trip.gear.indexOf(item)] = setMyClaim(item, person.id, requireInt(body.qty, 0, 9999, "數量不正確"));
      return trip;
    }
    if (body.op === "assign") {
      // Host-only: record a claim on behalf of a member who already agreed
      // in chat (e.g. LINE), so it shows exactly like they claimed it.
      if (!room.hostId || room.hostId !== person.id) throw new AppError("只有主辦人可以代認領", 403);
      const item = trip.gear.find((entry) => entry.id === body.id);
      if (!item) throw new AppError("找不到這個項目", 404);
      const targetId = idByName(room, body.nickname);
      trip.gear[trip.gear.indexOf(item)] = setMyClaim(item, targetId, requireInt(body.qty, 0, 9999, "數量不正確"));
      return trip;
    }
    if (body.op === "clean-notes") {
      // Host-only: once claims are recorded, "X帶" notes are redundant.
      // Strip the bringer prefix, keep any extra info after it.
      if (!room.hostId || room.hostId !== person.id) throw new AppError("只有主辦人可以清理備註", 403);
      for (const item of trip.gear) {
        if (!item.note || item.claims.length === 0) continue;
        const cleaned = item.note
          .replace(/^(Alice|黃鈺婷|Jennn|Sun)(帶|訂|保管)，?/, "")
          .replace(/^黃鈺婷(?=代買)/, "")
          .trim();
        item.note = cleaned || null;
      }
      return trip;
    }
    if (body.op === "packed") {
      const item = trip.gear.find((entry) => entry.id === body.id);
      if (!item) throw new AppError("找不到這個項目", 404);
      if (typeof body.packed !== "boolean") throw new AppError("請再試一次", 400);
      const next = setMyPacked(item, person.id, body.packed);
      if (!next) throw new AppError("請先認領", 400);
      trip.gear[trip.gear.indexOf(item)] = next;
      return trip;
    }
    if (body.op === "edit") {
      const item = trip.gear.find((entry) => entry.id === body.id);
      if (!item) throw new AppError("找不到這個項目", 404);
      if (typeof body.category !== "string" || !isGearCategory(body.category)) throw new AppError("請選分類", 400);
      const message = applyGearEdit(item, {
        name: requireText(body.name, 1, 24, "請填物品名稱"),
        category: body.category,
        targetQty: requireInt(body.targetQty, 1, 9999, "請填目標數量"),
        unit: optionalText(body.unit, 8, "單位太長"),
      });
      if (message) throw new AppError(message, 400);
      return trip;
    }
    if (body.op === "add") {
      if (trip.gear.length >= 80) throw new AppError("清單太長了", 400);
      if (typeof body.category !== "string" || !isGearCategory(body.category)) throw new AppError("請選分類", 400);
      trip.gear.push({
        id: randomUUID(),
        name: requireText(body.name, 1, 24, "請填物品名稱"),
        category: body.category,
        targetQty: requireInt(body.targetQty, 1, 9999, "請填目標數量"),
        unit: optionalText(body.unit, 8, "單位太長"),
        note: optionalText(body.note, 40, "備註太長"),
        proposedBy: person.id,
        claims: [],
      });
      return trip;
    }
    throw new AppError("無法操作", 400);
  });
  return publish(doc, room, person.id);
}

export async function deleteGear(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    const item = trip.gear.find((entry) => entry.id === body.id);
    if (!item) throw new AppError("找不到這個項目", 404);
    if (!canDeleteGear(item, person.id)) throw new AppError("這個項目不能刪", 403);
    trip.gear = trip.gear.filter((entry) => entry.id !== item.id);
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function postPacking(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    const list = packingOf(trip, person.id);
    if (body.op === "toggle") {
      const item = list.find((entry) => entry.id === body.id);
      if (!item) throw new AppError("找不到這個項目", 404);
      if (typeof body.checked !== "boolean") throw new AppError("請再試一次", 400);
      item.checked = body.checked;
      return trip;
    }
    if (body.op === "add") {
      if (list.length >= 80) throw new AppError("清單太長了", 400);
      if (typeof body.category !== "string" || !isPackCategory(body.category)) throw new AppError("請選分類", 400);
      list.push({ id: randomUUID(), title: requireText(body.title, 1, 24, "請填物品"), category: body.category, checked: false, custom: true });
      return trip;
    }
    throw new AppError("無法操作", 400);
  });
  return publish(doc, room, person.id);
}

export async function deletePacking(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    const list = packingOf(trip, person.id);
    const before = list.length;
    trip.packing[person.id] = list.filter((item) => item.id !== body.id);
    if (trip.packing[person.id].length === before) throw new AppError("找不到這個項目", 404);
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function postExpense(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    if (body.op === "settle") {
      const fromId = idByName(room, body.from);
      const toId = idByName(room, body.to);
      const cents = requireInt(body.cents, 1, 100_000_000, "金額不正確");
      if (fromId === toId) throw new AppError("不能結給自己", 400);
      if (!canSettleTransfer(person.id, fromId, toId)) throw new AppError("只能結自己的帳", 403);
      trip.settlements.push({ id: randomUUID(), fromId, toId, cents, createdAt: new Date().toISOString() });
      return trip;
    }
    if (body.op === "toggle-settled") {
      const current = trip.expenses.find((item) => item.id === body.id);
      if (!current) throw new AppError("找不到這筆帳", 404);
      if (typeof body.settled !== "boolean") throw new AppError("請再試一次", 400);
      current.settled = body.settled;
      return trip;
    }
    if (body.op === "settle-trip") throw new AppError("無法操作", 400);
    if (trip.expenses.length >= 400) throw new AppError("帳太長了", 400);
    trip.expenses.push(expenseFrom(room, body, new Date().toISOString(), randomUUID()));
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function patchExpense(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    const current = trip.expenses.find((item) => item.id === body.id);
    if (!current) throw new AppError("找不到這筆帳", 404);
    const next = expenseFrom(room, body, current.createdAt, current.id);
    next.settled = current.settled === true;
    trip.expenses[trip.expenses.indexOf(current)] = next;
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function deleteExpense(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    const before = trip.expenses.length;
    trip.expenses = trip.expenses.filter((item) => item.id !== body.id);
    if (trip.expenses.length === before) throw new AppError("找不到這筆帳", 404);
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function putFx(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    if (body.clear === true) {
      trip.fxOverride = null;
      return trip;
    }
    trip.fxOverride = { eur: requireRate(body.eur, 10, 80), isk: requireRate(body.isk, 0.01, 2) };
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function postMemory(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    if (trip.memories.length >= 40) throw new AppError("回憶太多了", 400);
    const memberIds = idsByNames(room, body.members, "請選參加的人");
    const memory: Memory = {
      id: randomUUID(),
      authorId: person.id,
      memberIds,
      text: requireText(body.text, 1, 120, "請寫下這段回憶"),
      place: optionalText(body.place, 24, "地點太長"),
      photos: requirePhotos(body.photos),
      createdAt: new Date().toISOString(),
    };
    trip.memories.push(memory);
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function deleteMemory(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    const memory = trip.memories.find((item) => item.id === body.id);
    if (!memory) throw new AppError("找不到這則", 404);
    if (memory.authorId !== person.id) throw new AppError("只能刪自己記的", 403);
    trip.memories = trip.memories.filter((item) => item.id !== memory.id);
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function postNote(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    if (body.op === "unlock") {
      if (body.confirm !== true || body.acknowledge !== true) throw new AppError("需要兩段確認才能解鎖", 400);
      if (room.hostId !== person.id) throw new AppError("只有主辦人可以解鎖", 403);
      trip.notesUnlocked = true;
      return trip;
    }
    if (surpriseOpen(trip.notesUnlocked, Date.now())) throw new AppError("已經解鎖", 403);
    if (typeof body.body !== "string") throw new AppError("請寫下內容", 400);
    const text = body.body.trim().replace(/\s+/g, " ");
    if (text.length > 200) throw new AppError("請寫在 200 字以內", 400);
    const toId = body.scope === "group" ? null : idByName(room, body.to);
    if (toId === person.id) throw new AppError("不用寫給自己", 400);
    trip.notes = trip.notes.filter((note) => note.fromId !== person.id || note.toId !== toId);
    if (text) {
      const note: Note = { id: randomUUID(), fromId: person.id, toId, body: text, updatedAt: new Date().toISOString() };
      trip.notes.push(note);
    }
    return trip;
  });
  return publish(doc, room, person.id);
}

export async function postWheel(body: Record<string, unknown>): Promise<{ hub: HubState; winner: string }> {
  const { room, person } = await context();
  let winner = "";
  const doc = await mutateTrip((trip) => {
    const topic = requireText(body.topic, 1, 24, "請寫這次要抽什麼");
    const memberIds = idsByNames(room, body.members, "請選參加的人");
    if (memberIds.length < 2) throw new AppError("至少兩個人才抽得起來", 400);
    if (trip.draws.length >= 80) trip.draws.shift();
    const winnerId = pickWinnerId(memberIds);
    const draw: Draw = { id: randomUUID(), topic, memberIds, winnerId, createdAt: new Date().toISOString() };
    trip.draws.push(draw);
    winner = room.participants.find((entry) => entry.id === winnerId)?.nickname ?? "";
    return trip;
  });
  return { hub: await publish(doc, room, person.id), winner };
}

export async function postProfile(body: Record<string, unknown>): Promise<HubState> {
  if (typeof body.nickname === "string") await renameMe(body.nickname);
  if (typeof body.image === "string") return postAvatar({ image: body.image });
  const { room, person } = await context();
  return publish(await readTrip(), room, person.id);
}

export async function postAvatar(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  const doc = await mutateTrip((trip) => {
    if (body.image == null || body.image === "") {
      delete trip.avatars[person.id];
      return trip;
    }
    if (typeof body.image !== "string" || !isAvatarData(body.image)) throw new AppError("大頭貼無法使用", 400);
    trip.avatars[person.id] = body.image;
    return trip;
  });
  return publish(doc, room, person.id);
}

async function replaceBlob<T extends { version: number }>(key: string, next: (current: T | null) => T | null): Promise<void> {
  const store = getStore();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const current = await store.getBlob<T>(key);
    const created = next(current);
    if (!created) return;
    if (!current) {
      created.version = 1;
      try {
        await store.insertBlob(key, created);
        return;
      } catch (error) {
        if (error instanceof AppError && error.status === 409) continue;
        throw error;
      }
    }
    created.version = current.version + 1;
    if (await store.replaceBlob(key, created, current.version)) return;
  }
  throw new AppError("剛剛有人同時操作，請再試一次", 409);
}

async function chargeImport(participantId: string): Promise<void> {
  const now = Date.now();
  await replaceBlob<ImportRateDoc>(IMPORT_RATE_KEY, (current) => {
    const decision = nextImportHits(current?.hits[participantId] ?? [], now);
    if (!decision.ok) throw new AppError("這個帳號匯入太多次了，請一小時後再試", 429);
    return { version: current?.version ?? 1, hits: { ...(current?.hits ?? {}), [participantId]: decision.hits } };
  });
}

export async function previewItinerary(body: Record<string, unknown>, signal?: AbortSignal): Promise<{ days: ReturnType<typeof diffImportDays>; missed: number[] }> {
  const { person } = await context();
  const text = typeof body.text === "string" ? body.text : "";
  let images: string[] = [];
  try {
    images = readImportImages(body.images);
  } catch (error) {
    throw new AppError(error instanceof Error ? error.message : "照片無法使用", 400);
  }
  if (!text.trim() && images.length === 0) throw new AppError("請先貼上行程或上傳照片", 400);
  if (text.length > 8000) throw new AppError("文字太長，請少貼一點", 400);
  const pixels = images.map(imageBytes);
  await chargeImport(person.id);
  let drafts;
  let missed: number[] = [];
  try {
    const { draftItinerary } = await import("./itinerary-ai");
    const read = await draftItinerary(text, uniqueTripDates(), signal, pixels);
    drafts = read.days;
    missed = read.missed;
  } catch (error) {
    if (signal?.aborted) throw new AppError("已取消", 400);
    const known = error instanceof Error ? error.message : "";
    const message = known === QUOTA_MESSAGE || known === RETRY_MESSAGE || known === "文字太長，請少貼一點" || known === "請先貼上行程或上傳照片"
      ? known
      : isQuotaError(error) ? QUOTA_MESSAGE : RETRY_MESSAGE;
    throw new AppError(message, message === QUOTA_MESSAGE ? 402 : 502);
  }
  return { days: diffImportDays(visibleStops(await readTrip()), drafts), missed };
}

export async function applyItinerary(body: Record<string, unknown>): Promise<HubState> {
  const { room, person } = await context();
  let selected;
  try {
    selected = parseImportSelection(body.days);
  } catch (error) {
    throw new AppError(error instanceof Error ? error.message : "請再整理一次", 400);
  }
  const current = await readTrip();
  const visible = visibleStops(current);
  const reason = importBlockReason(visible, selected);
  if (reason) throw new AppError(reason, 400);
  const next = buildImportedTrip(current, visible, selected, randomUUID);
  if ("error" in next) throw new AppError(next.error, 400);
  if (next.wrote === 0) throw new AppError("勾選要寫入的日子", 400);
  const doc = await mutateTrip((trip) => ({ ...trip, stops: next.stops, hiddenSeeds: next.hiddenSeeds }));
  return publish(doc, room, person.id);
}
