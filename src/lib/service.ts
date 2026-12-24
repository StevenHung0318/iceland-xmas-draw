import { randomUUID } from "node:crypto";

import { assignDraw } from "./derangement";
import { ensureEvent, EVENT_CAPACITY, EVENT_CODE, EVENT_TITLE } from "./event";
import { readEventPid } from "./event-session";
import { AppError } from "./errors";
import { hashPin, verifyPin } from "./pin";
import { toPublicRoom } from "./public-room";
import { getStore } from "./store";
import type { PublicRoom, RoomDoc } from "./types";
import { normalizeCode, normalizeNickname, optionalText, requirePin, requireText, sameName } from "./validate";
import { normalizeZhuyin } from "./zhuyin";

const LOCK_MS = 10 * 60 * 1000;

async function mutate(code: string, fn: (doc: RoomDoc) => Promise<RoomDoc> | RoomDoc): Promise<RoomDoc> {
  const store = getStore();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const current = await store.get(code);
    if (!current) throw new AppError("請再試一次", 404);
    const next = await fn(structuredClone(current));
    next.version = current.version + 1;
    next.code = current.code;
    if (await store.replace(next, current.version)) return next;
  }
  throw new AppError("剛剛有人同時操作，請再試一次", 409);
}

export async function renameMe(nicknameRaw: unknown): Promise<void> {
  const pid = await readEventPid();
  if (!pid) throw new AppError("請先登入", 401);
  const nickname = normalizeNickname(nicknameRaw);
  await mutate(EVENT_CODE, (room) => {
    const person = room.participants.find((entry) => entry.id === pid);
    if (!person) throw new AppError("請先登入", 401);
    if (room.participants.some((entry) => entry.id !== person.id && sameName(entry.nickname, nickname))) {
      throw new AppError("這個暱稱已經有人用了", 409);
    }
    person.nickname = nickname;
    return room;
  });
}

export async function getEvent(viewerId: string | null): Promise<PublicRoom> {
  const doc = await ensureEvent();
  const viewer = viewerId && doc.participants.some((person) => person.id === viewerId) ? viewerId : null;
  return toPublicRoom(doc, viewer);
}

export async function resetEvent(): Promise<PublicRoom> {
  if (process.env.ALLOW_EVENT_RESET !== "1") throw new AppError("找不到", 404);
  await ensureEvent();
  const doc = await mutate(EVENT_CODE, (room) => {
    room.title = EVENT_TITLE;
    room.capacity = EVENT_CAPACITY;
    room.budget = null;
    room.exchangeDate = null;
    room.hostId = "";
    room.status = "lobby";
    room.drawnAt = null;
    room.revealedAt = null;
    room.answersRevealedAt = null;
    room.participants = [];
    room.wishes = [];
    room.assignments = [];
    return room;
  });
  return toPublicRoom(doc, null);
}

export async function joinRoom(
  rawCode: string,
  nicknameRaw: unknown,
  pinRaw: unknown,
): Promise<{ room: PublicRoom; participantId: string }> {
  const code = normalizeCode(rawCode);
  const nickname = normalizeNickname(nicknameRaw);
  const pin = requirePin(pinRaw);
  let participantId = "";
  let failure: AppError | null = null;

  const doc = await mutate(code, async (room) => {
    const existing = room.participants.find((person) => sameName(person.nickname, nickname));
    if (existing) {
      if (existing.lockedUntil && Date.parse(existing.lockedUntil) > Date.now()) {
        throw new AppError("試太多次了，請 10 分鐘後再試", 429);
      }
      const valid = await verifyPin(pin, existing.pinHash);
      if (!valid) {
        existing.failedAttempts += 1;
        if (existing.failedAttempts >= 8) {
          existing.lockedUntil = new Date(Date.now() + LOCK_MS).toISOString();
          existing.failedAttempts = 0;
          failure = new AppError("試太多次了，請 10 分鐘後再試", 429);
        } else {
          failure = new AppError("密碼不對", 401);
        }
        return room;
      }
      existing.failedAttempts = 0;
      existing.lockedUntil = null;
      participantId = existing.id;
      return room;
    }
    if (room.status !== "lobby") throw new AppError("已經抽籤", 403);
    if (room.participants.length >= room.capacity) throw new AppError("人數已滿", 403);
    const id = randomUUID();
    if (!room.hostId) room.hostId = id;
    room.participants.push({
      id,
      nickname,
      pinHash: await hashPin(pin),
      createdAt: new Date().toISOString(),
      failedAttempts: 0,
      lockedUntil: null,
    });
    participantId = id;
    return room;
  });

  if (failure) throw failure;
  return { room: toPublicRoom(doc, participantId), participantId };
}

export async function saveWish(rawCode: string, participantId: string, input: Record<string, unknown>): Promise<PublicRoom> {
  const code = normalizeCode(rawCode);
  const zhuyin = normalizeZhuyin(input.zhuyin);
  if (!zhuyin) throw new AppError("請輸入 1 到 12 個注音字首", 400);
  const hint = requireText(input.hint, 1, 24, "請寫一個 24 字以內的提示");
  const answer = optionalText(input.answer, 40, "禮物正解請在 40 字以內");
  const doc = await mutate(code, (room) => {
    if (!room.participants.some((person) => person.id === participantId)) {
      throw new AppError("請先登入", 401);
    }
    if (room.status !== "lobby") throw new AppError("已經抽籤", 403);
    const next = {
      participantId,
      zhuyin,
      hint,
      answer,
      updatedAt: new Date().toISOString(),
    };
    const index = room.wishes.findIndex((wish) => wish.participantId === participantId);
    if (index >= 0) room.wishes[index] = next;
    else room.wishes.push(next);
    return room;
  });
  return toPublicRoom(doc, participantId);
}

export async function drawRoom(rawCode: string, participantId: string, confirm: unknown): Promise<PublicRoom> {
  if (confirm !== true) throw new AppError("請先確認再抽籤", 400);
  const code = normalizeCode(rawCode);
  const doc = await mutate(code, (room) => {
    if (!room.hostId || room.hostId !== participantId) throw new AppError("只有主辦人可以抽籤", 403);
    if (room.status !== "lobby") throw new AppError("已經抽過籤了", 409);
    if (room.participants.length !== room.capacity) throw new AppError("還沒有 5 人", 400);
    const missing = room.participants.some((person) => !room.wishes.some((wish) => wish.participantId === person.id));
    if (missing || room.wishes.length !== room.capacity) throw new AppError("還有人沒寫", 400);
    room.assignments = assignDraw(room.participants.map((person) => person.id));
    room.status = "drawn";
    room.drawnAt = new Date().toISOString();
    return room;
  });
  return toPublicRoom(doc, participantId);
}

export async function revealRoom(
  rawCode: string,
  participantId: string,
  confirm: unknown,
  acknowledge: unknown,
): Promise<PublicRoom> {
  if (confirm !== true || acknowledge !== true) throw new AppError("需要兩段確認才能揭曉", 400);
  const code = normalizeCode(rawCode);
  const doc = await mutate(code, (room) => {
    if (!room.hostId || room.hostId !== participantId) throw new AppError("只有主辦人可以揭曉", 403);
    if (room.status === "lobby") throw new AppError("還沒抽籤，不能揭曉", 400);
    if (room.status === "revealed") return room;
    room.status = "revealed";
    room.revealedAt = new Date().toISOString();
    return room;
  });
  return toPublicRoom(doc, participantId);
}

export async function revealAnswers(
  rawCode: string,
  participantId: string,
  confirm: unknown,
  acknowledge: unknown,
): Promise<PublicRoom> {
  if (confirm !== true || acknowledge !== true) throw new AppError("需要兩段確認才能公開正解", 400);
  const code = normalizeCode(rawCode);
  const doc = await mutate(code, (room) => {
    if (!room.hostId || room.hostId !== participantId) throw new AppError("只有主辦人可以公開正解", 403);
    if (room.status !== "revealed") throw new AppError("還沒揭曉配對，不能公開正解", 400);
    if (room.answersRevealedAt) return room;
    room.answersRevealedAt = new Date().toISOString();
    return room;
  });
  return toPublicRoom(doc, participantId);
}
