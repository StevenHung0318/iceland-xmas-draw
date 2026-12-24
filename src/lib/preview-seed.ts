import { randomUUID } from "node:crypto";

import { EVENT_CAPACITY, EVENT_CODE, ensureEvent } from "./event";
import { readEventPid } from "./event-session";
import { AppError } from "./errors";
import { setMyClaim, setMyPacked, type GearItem } from "./gear";
import type { Draw, Expense, Memory, Note, Settlement, TripDoc } from "./hub-types";
import { hashPin } from "./pin";
import { PREVIEW_PHOTO_AURORA, PREVIEW_PHOTO_SNOW } from "./preview-photos";
import { getStore } from "./store";
import { mutateTripDocument } from "./trip-service";
import type { Participant, RoomDoc } from "./types";
import { sameName } from "./validate";

export const PREVIEW_MEMBERS = ["Steven", "Alice", "Una", "S", "Jen"] as const;
export type PreviewMember = (typeof PREVIEW_MEMBERS)[number];

/** Shared by newly created mock members. An existing Steven keeps his own PIN. */
export const PREVIEW_NEW_PIN = "1357";

export type FreshMember = { id: string; pinHash: string; createdAt: string };

type PrefixEnv = { REDIS_KEY_PREFIX?: string; [key: string]: string | undefined };

export function assertPreviewSeed(env: PrefixEnv = process.env): void {
  if (!env.REDIS_KEY_PREFIX) throw new AppError("找不到", 403);
}

export function previewRoster(participants: Participant[], viewerId: string | null, fresh: FreshMember[]): Participant[] {
  const viewer = viewerId ? participants.find((person) => person.id === viewerId) : undefined;
  if (viewer && !PREVIEW_MEMBERS.some((name) => sameName(name, viewer.nickname))) {
    throw new AppError("請先登出，或用 Steven 登入後再載入", 409);
  }
  return PREVIEW_MEMBERS.map((name, index) => {
    const existing = participants.find((person) => sameName(person.nickname, name));
    if (existing) return { ...existing, nickname: name, failedAttempts: 0, lockedUntil: null };
    const made = fresh[index];
    if (!made) throw new AppError("請再試一次", 500);
    return {
      id: made.id,
      nickname: name,
      pinHash: made.pinHash,
      createdAt: made.createdAt,
      failedAttempts: 0,
      lockedUntil: null,
    };
  });
}

function pid(ids: Record<string, string>, name: PreviewMember): string {
  const id = ids[name];
  if (!id) throw new AppError("找不到這位團員", 400);
  return id;
}

export function buildPreviewActivities(ids: Record<PreviewMember, string>): Pick<TripDoc, "gear" | "expenses" | "settlements" | "memories" | "draws" | "notes"> {
  let gear: GearItem[] = [
    { id: "gear:adapter", name: "歐規圓孔轉接頭", category: "電子＆充電", targetQty: 3, unit: "個", note: "三孔多孔佳", proposedBy: null, claims: [] },
    { id: "gear:strip", name: "多孔延長線", category: "電子＆充電", targetQty: 2, unit: "條", note: null, proposedBy: null, claims: [] },
    { id: "gear:car", name: "車用快充＋充電線", category: "電子＆充電", targetQty: 2, unit: "組", note: null, proposedBy: null, claims: [] },
    { id: "gear:noodle", name: "台灣泡麵", category: "飲食＆生活", targetQty: 10, unit: "碗", note: null, proposedBy: null, claims: [] },
    { id: "gear:bottle", name: "保溫瓶 / 悶燒罐", category: "飲食＆生活", targetQty: 2, unit: "個", note: null, proposedBy: null, claims: [] },
    { id: "gear:bags", name: "夾鏈袋與環保購物袋", category: "飲食＆生活", targetQty: 2, unit: "組", note: null, proposedBy: null, claims: [] },
    { id: "gear:meds", name: "綜合感冒與腸胃常備藥", category: "藥品＆應急", targetQty: 1, unit: "組", note: null, proposedBy: null, claims: [] },
    { id: "gear:heat", name: "暖暖包（貼式＋手握）", category: "保暖＆衣物", targetQty: 30, unit: "片", note: null, proposedBy: null, claims: [] },
    { id: "gear:motion", name: "暈車藥", category: "藥品＆應急", targetQty: 1, unit: "盒", note: null, proposedBy: null, claims: [] },
    { id: "gear:tripod", name: "雪地腳架（拍極光用）", category: "其他", targetQty: 1, unit: "支", note: null, proposedBy: null, claims: [] },
    { id: "gear:power", name: "高容量行動電源", category: "電子＆充電", targetQty: 2, unit: "顆", note: null, proposedBy: null, claims: [] },
  ];
  const take = (gearId: string, name: PreviewMember, qty: number, packed = false) => {
    const index = gear.findIndex((item) => item.id === gearId);
    if (index < 0) return;
    gear[index] = setMyClaim(gear[index], pid(ids, name), qty);
    if (packed) {
      const next = setMyPacked(gear[index], pid(ids, name), true);
      if (next) gear[index] = next;
    }
  };
  take("gear:adapter", "Steven", 1);
  take("gear:adapter", "Alice", 1);
  take("gear:adapter", "Una", 1);
  take("gear:strip", "Una", 1);
  take("gear:strip", "Jen", 1);
  take("gear:car", "Alice", 1);
  take("gear:car", "S", 1);
  take("gear:noodle", "Steven", 4);
  take("gear:noodle", "Jen", 4);
  take("gear:noodle", "Alice", 2);
  take("gear:bottle", "Steven", 1, true);
  take("gear:bottle", "Alice", 1);
  take("gear:bags", "Jen", 1);
  take("gear:bags", "Una", 1);
  take("gear:meds", "S", 1, true);
  take("gear:heat", "Steven", 10);
  take("gear:heat", "Jen", 10);
  take("gear:heat", "Alice", 10);
  take("gear:motion", "Una", 1);
  take("gear:tripod", "Steven", 1, true);
  take("gear:power", "S", 1);
  take("gear:power", "Jen", 1);

  const everyone = PREVIEW_MEMBERS.map((name) => pid(ids, name));
  const at = (day: string) => `${day}T12:00:00.000Z`;
  const expenses: Expense[] = [
    {
      id: "preview-expense-market",
      title: "超市採買",
      amount: 86.4,
      currency: "EUR",
      category: "超市",
      payerId: pid(ids, "Steven"),
      mode: "equal",
      splitIds: everyone,
      custom: null,
      createdAt: at("2026-12-22"),
    },
    {
      id: "preview-expense-fuel",
      title: "租車加油",
      amount: 14800,
      currency: "ISK",
      category: "油錢",
      payerId: pid(ids, "Alice"),
      mode: "equal",
      splitIds: everyone,
      custom: null,
      createdAt: at("2026-12-28"),
    },
    {
      id: "preview-expense-dinner",
      title: "晚餐",
      amount: 2400,
      currency: "TWD",
      category: "餐廳",
      payerId: pid(ids, "Una"),
      mode: "custom",
      splitIds: everyone,
      custom: [
        { participantId: pid(ids, "Steven"), amount: 600 },
        { participantId: pid(ids, "Alice"), amount: 480 },
        { participantId: pid(ids, "Una"), amount: 480 },
        { participantId: pid(ids, "S"), amount: 420 },
        { participantId: pid(ids, "Jen"), amount: 420 },
      ],
      createdAt: at("2026-12-29"),
    },
  ];
  const settlements: Settlement[] = [
    {
      id: "preview-settle-alice",
      fromId: pid(ids, "Alice"),
      toId: pid(ids, "Steven"),
      cents: 80000,
      createdAt: at("2026-12-30"),
    },
  ];
  const memories: Memory[] = [
    {
      id: "preview-memory-aurora",
      authorId: pid(ids, "Steven"),
      memberIds: [pid(ids, "Steven"), pid(ids, "Alice")],
      text: "路燈是極光吧？",
      place: "羅瓦涅米",
      photos: [PREVIEW_PHOTO_AURORA, PREVIEW_PHOTO_SNOW],
      createdAt: at("2026-12-23"),
    },
    {
      id: "preview-memory-glacier",
      authorId: pid(ids, "Una"),
      memberIds: [pid(ids, "Una"), pid(ids, "Jen"), pid(ids, "S")],
      text: "冰河湖的風比照片大聲",
      place: "冰河湖",
      photos: [PREVIEW_PHOTO_SNOW],
      createdAt: at("2027-01-01"),
    },
  ];
  const draws: Draw[] = [
    {
      id: "preview-draw-drive",
      topic: "今晚誰開車",
      memberIds: everyone,
      winnerId: pid(ids, "S"),
      createdAt: at("2026-12-27"),
    },
    {
      id: "preview-draw-soak",
      topic: "誰先去泡溫泉",
      memberIds: everyone,
      winnerId: pid(ids, "Alice"),
      createdAt: at("2026-12-31"),
    },
  ];
  const notes: Note[] = [
    { id: "preview-note-steven-group", fromId: pid(ids, "Steven"), toId: null, body: "謝謝大家一起把這趟走完。", updatedAt: at("2027-01-03") },
    { id: "preview-note-alice-group", fromId: pid(ids, "Alice"), toId: null, body: "極光那晚我會一直記得。", updatedAt: at("2027-01-03") },
    { id: "preview-note-alice-steven", fromId: pid(ids, "Alice"), toId: pid(ids, "Steven"), body: "謝謝你當司機。", updatedAt: at("2027-01-03") },
    { id: "preview-note-jen-steven", fromId: pid(ids, "Jen"), toId: pid(ids, "Steven"), body: "泡麵是這趟的英雄。", updatedAt: at("2027-01-03") },
    { id: "preview-note-s-alice", fromId: pid(ids, "S"), toId: pid(ids, "Alice"), body: "下一趟換我訂餐廳。", updatedAt: at("2027-01-03") },
    { id: "preview-note-steven-jen", fromId: pid(ids, "Steven"), toId: pid(ids, "Jen"), body: "暖暖包都靠你。", updatedAt: at("2027-01-03") },
  ];
  return { gear, expenses, settlements, memories, draws, notes };
}

async function mutateRoom(fn: (room: RoomDoc) => RoomDoc): Promise<RoomDoc> {
  const store = getStore();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const current = await store.get(EVENT_CODE);
    if (!current) throw new AppError("請再試一次", 404);
    const next = fn(structuredClone(current));
    next.version = current.version + 1;
    next.code = current.code;
    if (await store.replace(next, current.version)) return next;
  }
  throw new AppError("剛剛有人同時操作，請再試一次", 409);
}

export async function seedPreview(): Promise<{ ok: true; signedIn: boolean; createdSteven: boolean }> {
  assertPreviewSeed();
  await ensureEvent();
  const viewerId = await readEventPid();
  const fresh = await Promise.all(
    PREVIEW_MEMBERS.map(async () => ({
      id: randomUUID(),
      pinHash: await hashPin(PREVIEW_NEW_PIN),
      createdAt: new Date().toISOString(),
    })),
  );
  let createdSteven = false;
  const room = await mutateRoom((current) => {
    createdSteven = !current.participants.some((person) => sameName(person.nickname, "Steven"));
    const before = new Set(current.participants.map((person) => person.id));
    current.participants = previewRoster(current.participants, viewerId, fresh);
    current.hostId = current.participants[0]?.id ?? "";
    current.capacity = EVENT_CAPACITY;
    const after = new Set(current.participants.map((person) => person.id));
    current.wishes = current.wishes.filter((wish) => after.has(wish.participantId));
    const same = before.size === after.size && [...before].every((id) => after.has(id));
    if (!same) {
      current.assignments = [];
      current.status = "lobby";
      current.drawnAt = null;
      current.revealedAt = null;
      current.answersRevealedAt = null;
    }
    return current;
  });
  const ids = Object.fromEntries(room.participants.map((person) => [person.nickname, person.id])) as Record<PreviewMember, string>;
  await mutateTripDocument((trip) => {
    const patch = buildPreviewActivities(ids);
    trip.gear = patch.gear;
    trip.expenses = patch.expenses;
    trip.settlements = patch.settlements;
    trip.memories = patch.memories;
    trip.draws = patch.draws;
    trip.notes = patch.notes;
    trip.notesUnlocked = false;
    return trip;
  });
  const signedIn = Boolean(viewerId && room.participants.some((person) => person.id === viewerId));
  return { ok: true, signedIn, createdSteven };
}
