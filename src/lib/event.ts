import { AppError } from "./errors";
import { getStore } from "./store";
import type { RoomDoc } from "./types";

export const EVENT_CODE = "ICELND";
export const EVENT_TITLE = "冰島團 聖誕交換禮物";
export const EVENT_CAPACITY = 5;

function blankEvent(): RoomDoc {
  return {
    version: 1,
    code: EVENT_CODE,
    title: EVENT_TITLE,
    capacity: EVENT_CAPACITY,
    budget: null,
    exchangeDate: null,
    hostId: "",
    status: "lobby",
    createdAt: new Date().toISOString(),
    drawnAt: null,
    revealedAt: null,
    answersRevealedAt: null,
    participants: [],
    wishes: [],
    assignments: [],
  };
}

export async function ensureEvent(): Promise<RoomDoc> {
  const store = getStore();
  const existing = await store.get(EVENT_CODE);
  if (existing) return existing;
  const doc = blankEvent();
  try {
    await store.insert(doc);
    return doc;
  } catch (error) {
    if (error instanceof AppError && error.status === 409) {
      const raced = await store.get(EVENT_CODE);
      if (raced) return raced;
    }
    throw error;
  }
}
