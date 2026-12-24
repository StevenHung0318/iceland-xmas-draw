import assert from "node:assert/strict";
import test from "node:test";

import { toPublicRoom } from "./public-room";
import type { RoomDoc } from "./types";

function room(status: RoomDoc["status"]): RoomDoc {
  return {
    version: 3,
    code: "AB3K9Q",
    title: "測試",
    capacity: 3,
    budget: "300 元",
    exchangeDate: "2026-12-25",
    hostId: "a",
    status,
    createdAt: "2026-12-01T00:00:00.000Z",
    drawnAt: status === "lobby" ? null : "2026-12-02T00:00:00.000Z",
    revealedAt: status === "revealed" ? "2026-12-20T00:00:00.000Z" : null,
    answersRevealedAt: null,
    participants: [
      { id: "a", nickname: "小雪", pinHash: "scrypt$salt$hash", createdAt: "", failedAttempts: 0, lockedUntil: null },
      { id: "b", nickname: "阿凱", pinHash: "scrypt$salt$hash", createdAt: "", failedAttempts: 0, lockedUntil: null },
      { id: "c", nickname: "米亞", pinHash: "scrypt$salt$hash", createdAt: "", failedAttempts: 0, lockedUntil: null },
    ],
    wishes: [
      { participantId: "a", zhuyin: "ㄅㄅ", hint: "紅色的", answer: "蘋果", updatedAt: "" },
      { participantId: "b", zhuyin: "ㄆㄆ", hint: "黃色的", answer: "香蕉", updatedAt: "" },
      { participantId: "c", zhuyin: "ㄇㄇ", hint: "紫色的", answer: "葡萄", updatedAt: "" },
    ],
    assignments: [
      { drawerId: "a", authorId: "b", slipNo: 2 },
      { drawerId: "b", authorId: "c", slipNo: 3 },
      { drawerId: "c", authorId: "a", slipNo: 1 },
    ],
  };
}

test("before reveal a viewer only receives their own slip contents", () => {
  const view = toPublicRoom(room("drawn"), "a");
  const raw = JSON.stringify(view);
  assert.deepEqual(view.mySlip, { zhuyin: "ㄆㄆ", hint: "黃色的" });
  assert.equal(raw.includes("slipNo"), false);
  assert.equal(view.board, null);
  assert.equal(view.you?.wish, null);
  for (const secret of ["香蕉", "蘋果", "葡萄", "紅色的", "紫色的", "ㄅㄅ", "ㄇㄇ", "scrypt", "pinHash", "authorId", "drawerId"]) {
    assert.equal(raw.includes(secret), false, secret);
  }
});

test("lobby shows your own wish and nobody else's", () => {
  const view = toPublicRoom(room("lobby"), "a");
  const raw = JSON.stringify(view);
  assert.equal(view.mySlip, null);
  assert.deepEqual(view.you?.wish, { zhuyin: "ㄅㄅ", hint: "紅色的", answer: "蘋果" });
  for (const secret of ["香蕉", "葡萄", "黃色的", "紫色的", "ㄆㄆ", "ㄇㄇ", "scrypt"]) {
    assert.equal(raw.includes(secret), false, secret);
  }
});

test("reveal shows the full board only to a participant", () => {
  const view = toPublicRoom(room("revealed"), "a");
  assert.equal(view.board?.length, 3);
  assert.equal(view.mySlip?.authorNickname, "阿凱");
  const stranger = toPublicRoom(room("revealed"), null);
  assert.equal(stranger.board, null);
  assert.equal(stranger.mySlip, null);
  assert.equal(JSON.stringify(stranger).includes("香蕉"), false);
});

test("after pair reveal the answers stay hidden until the answers stage", () => {
  const view = toPublicRoom(room("revealed"), "a");
  assert.equal(view.answersRevealed, false);
  assert.equal(view.mySlip?.answer, undefined);
  for (const pair of view.board ?? []) assert.equal(pair.answer, null);
  for (const secret of ["香蕉", "蘋果", "葡萄"]) {
    assert.equal(JSON.stringify(view).includes(secret), false, secret);
  }
});

test("answers stage unlocks the board answers and the slip answer", () => {
  const doc = room("revealed");
  doc.answersRevealedAt = "2026-12-25T00:00:00.000Z";
  const view = toPublicRoom(doc, "a");
  assert.equal(view.answersRevealed, true);
  assert.equal(view.mySlip?.answer, "香蕉");
  assert.equal(view.board?.find((pair) => pair.giver === "小雪")?.answer, "香蕉");
});
