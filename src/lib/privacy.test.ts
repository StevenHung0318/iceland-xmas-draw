import assert from "node:assert/strict";
import test from "node:test";

import { setMyClaim, type GearItem, type PackItem } from "./gear";
import { toPublicHub, toRecap } from "./hub-public";
import type { TripDoc } from "./hub-types";
import { toPublicNotes } from "./privacy";
import { surpriseOpen } from "./trip-phase";
import type { RoomDoc } from "./types";

const names = new Map([
  ["pid-a", "小雪"],
  ["pid-b", "阿凱"],
  ["pid-c", "米亞"],
]);

function room(): RoomDoc {
  return {
    version: 2,
    code: "ICELND",
    title: "冰島團 聖誕交換禮物",
    capacity: 5,
    budget: null,
    exchangeDate: null,
    hostId: "pid-a",
    status: "drawn",
    createdAt: "2026-12-01T00:00:00.000Z",
    drawnAt: "2026-12-02T00:00:00.000Z",
    revealedAt: null,
    answersRevealedAt: null,
    participants: [
      { id: "pid-a", nickname: "小雪", pinHash: "scrypt$salt$hash", createdAt: "", failedAttempts: 0, lockedUntil: null },
      { id: "pid-b", nickname: "阿凱", pinHash: "scrypt$salt$hash", createdAt: "", failedAttempts: 0, lockedUntil: null },
      { id: "pid-c", nickname: "米亞", pinHash: "scrypt$salt$hash", createdAt: "", failedAttempts: 0, lockedUntil: null },
    ],
    wishes: [
      { participantId: "pid-a", zhuyin: "ㄅㄅ", hint: "紅色的", answer: "秘密蘋果", updatedAt: "" },
      { participantId: "pid-b", zhuyin: "ㄆㄆ", hint: "黃色的", answer: "秘密香蕉", updatedAt: "" },
      { participantId: "pid-c", zhuyin: "ㄇㄇ", hint: "紫色的", answer: "秘密葡萄", updatedAt: "" },
    ],
    assignments: [
      { drawerId: "pid-a", authorId: "pid-b", slipNo: 2 },
      { drawerId: "pid-b", authorId: "pid-c", slipNo: 3 },
      { drawerId: "pid-c", authorId: "pid-a", slipNo: 1 },
    ],
  };
}

function trip(): TripDoc {
  const gear: GearItem[] = [
    {
      id: "gear:adapter",
      name: "歐規圓孔轉接頭",
      category: "電子＆充電",
      targetQty: 3,
      unit: "個",
      note: null,
      proposedBy: null,
      claims: [],
    },
  ];
  gear[0] = setMyClaim(gear[0], "pid-a", 1);
  return {
    version: 4,
    stops: [],
    gear,
    packing: {
      "pid-a": [{ id: "pack:base", title: "發熱衣褲", category: "洋蔥保暖穿搭", checked: false, custom: false } satisfies PackItem],
      "pid-b": [{ id: "secret-pack", title: "別人的私密行李", category: "個人用品", checked: false, custom: true }],
    },
    expenses: [],
    settlements: [],
    memories: [{ id: "m1", authorId: "pid-b", memberIds: ["pid-b"], text: "阿凱的秘密回憶", place: null, photos: [], createdAt: "2026-12-21T00:00:00.000Z" }],
    draws: [{ id: "d1", topic: "洗碗", memberIds: ["pid-a", "pid-b"], winnerId: "pid-b", createdAt: "2026-12-22T00:00:00.000Z" }],
    avatars: {},
    notesUnlocked: false,
    notes: [
      { id: "g1", fromId: "pid-a", toId: null, body: "我寫給團隊的草稿", updatedAt: "" },
      { id: "g2", fromId: "pid-b", toId: null, body: "阿凱的團隊悄悄話", updatedAt: "" },
      { id: "n2", fromId: "pid-b", toId: "pid-a", body: "阿凱寫給小雪的悄悄話", updatedAt: "" },
      { id: "n3", fromId: "pid-c", toId: "pid-b", body: "米亞寫給阿凱的另一則", updatedAt: "" },
    ],
    fxOverride: null,
  };
}

const fx = { eur: 35, isk: 0.235, source: "fallback" as const };
const before = Date.parse("2026-12-13T04:00:00.000Z");

test("locked notes expose only the viewer's own drafts", () => {
  const hidden = toPublicNotes(trip().notes, false, "pid-a", names);
  assert.equal(hidden.open, false);
  assert.equal(hidden.groupDraft, "我寫給團隊的草稿");
  assert.equal(hidden.groupLetters, null);
  assert.equal(hidden.received, null);
  const raw = JSON.stringify(hidden);
  assert.equal(raw.includes("阿凱的團隊悄悄話"), false);
  assert.equal(raw.includes("阿凱寫給小雪的悄悄話"), false);
  assert.equal(raw.includes("米亞寫給阿凱的另一則"), false);

  const open = toPublicNotes(trip().notes, true, "pid-a", names);
  assert.equal(open.groupLetters?.some((note) => note.body === "阿凱的團隊悄悄話"), true);
  assert.equal(open.received?.some((note) => note.body === "阿凱寫給小雪的悄悄話"), true);
  assert.equal(JSON.stringify(open).includes("米亞寫給阿凱的另一則"), false);
});

test("the hub hides other suitcases, sealed letters, and gift answers", () => {
  const view = toPublicHub(trip(), room(), "pid-a", fx, before);
  const raw = JSON.stringify(view);
  assert.equal(view.me.id, "pid-a");
  assert.equal(raw.split("pid-a").length - 1, 1);
  for (const secret of ["pid-b", "scrypt", "別人的私密行李", "阿凱的團隊悄悄話", "阿凱寫給小雪的悄悄話", "米亞寫給阿凱的另一則", "秘密香蕉", "slipNo"]) {
    assert.equal(raw.includes(secret), false, secret);
  }
  assert.equal(view.finale, false);
  assert.equal(view.notes.received, null);
  assert.equal(view.packing.some((item) => item.title === "發熱衣褲"), true);
  assert.equal(view.draws[0]?.winner.nickname, "阿凱");
});

test("the recap stays sealed until the finale", () => {
  const sealed = toRecap(trip(), room(), "pid-a", fx, before);
  assert.equal(sealed.open, false);
  assert.equal(sealed.gifts, null);
  assert.equal(sealed.notes, null);
  assert.equal(sealed.groupLetters, null);
  assert.equal(sealed.memories.length, 0);
  assert.equal(JSON.stringify(sealed).includes("阿凱的秘密回憶"), false);

  const later = Date.parse("2027-01-03T16:00:00.000Z");
  assert.equal(surpriseOpen(false, later), true);
  const open = toRecap(trip(), room(), "pid-a", fx, later);
  assert.equal(open.open, true);
  assert.equal(open.notes?.some((note) => note.body === "阿凱寫給小雪的悄悄話"), true);
  assert.equal(open.groupLetters?.some((note) => note.body === "阿凱的團隊悄悄話"), true);
  assert.equal(JSON.stringify(open.notes).includes("米亞寫給阿凱的另一則"), false);
  assert.equal(open.memories[0]?.text, "阿凱的秘密回憶");
});
