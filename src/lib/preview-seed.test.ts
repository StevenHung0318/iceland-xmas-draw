import assert from "node:assert/strict";
import test from "node:test";

import { AppError } from "./errors";
import { isMemoryPhoto } from "./avatar";
import { PREVIEW_PHOTO_AURORA, PREVIEW_PHOTO_SNOW } from "./preview-photos";
import { assertPreviewSeed, buildPreviewActivities, previewRoster, type FreshMember } from "./preview-seed";
import type { Participant } from "./types";

function person(id: string, nickname: string, pinHash = "keep-me"): Participant {
  return { id, nickname, pinHash, createdAt: "2026-01-01T00:00:00.000Z", failedAttempts: 2, lockedUntil: "2026-01-01T00:10:00.000Z" };
}

function fresh(): FreshMember[] {
  return ["Steven", "Alice", "Una", "S", "Jen"].map((name, index) => ({
    id: `new-${name}`,
    pinHash: `hash-${index}`,
    createdAt: "2026-12-13T00:00:00.000Z",
  }));
}

test("preview seed is refused when the redis prefix is empty", () => {
  assert.throws(() => assertPreviewSeed({}), (error: unknown) => error instanceof AppError && error.status === 403);
  assert.throws(() => assertPreviewSeed({ REDIS_KEY_PREFIX: "" }), (error: unknown) => error instanceof AppError && error.status === 403);
  assert.doesNotThrow(() => assertPreviewSeed({ REDIS_KEY_PREFIX: "preview:" }));
});

test("seeding keeps a signed-in Steven and adds the other four", () => {
  const roster = previewRoster(
    [person("steven-id", "Steven", "steven-pin"), person("other-id", "小雪")],
    "steven-id",
    fresh(),
  );
  assert.deepEqual(roster.map((entry) => entry.nickname), ["Steven", "Alice", "Una", "S", "Jen"]);
  assert.equal(roster[0]?.id, "steven-id");
  assert.equal(roster[0]?.pinHash, "steven-pin");
  assert.equal(roster[0]?.failedAttempts, 0);
  assert.equal(roster[1]?.id, "new-Alice");
  assert.equal(roster.find((entry) => entry.nickname === "小雪"), undefined);
});

test("seeding refuses to drop a signed-in person who is not in the mock five", () => {
  assert.throws(
    () => previewRoster([person("snow-id", "小雪")], "snow-id", fresh()),
    (error: unknown) => error instanceof AppError && error.status === 409,
  );
});

test("preview activities cover gear, three currencies, photos, spins, and letters", () => {
  const ids = { Steven: "s", Alice: "a", Una: "u", S: "x", Jen: "j" };
  const activities = buildPreviewActivities(ids);
  assert.deepEqual(activities.expenses.map((expense) => expense.currency), ["EUR", "ISK", "TWD"]);
  assert.equal(activities.expenses[2]?.mode, "custom");
  assert.equal(activities.settlements[0]?.fromId, "a");
  assert.equal(activities.settlements[0]?.toId, "s");
  assert.equal(activities.memories[0]?.photos.length, 2);
  assert.equal(activities.memories[1]?.photos.length, 1);
  assert.equal(isMemoryPhoto(PREVIEW_PHOTO_AURORA), true);
  assert.equal(isMemoryPhoto(PREVIEW_PHOTO_SNOW), true);
  assert.equal(activities.draws.length, 2);
  assert.ok(activities.notes.some((note) => note.toId == null && note.fromId === "s"));
  assert.ok(activities.notes.some((note) => note.toId === "s" && note.fromId === "a"));
  assert.ok(activities.notes.some((note) => note.toId === "a" && note.fromId === "x"));
  const adapter = activities.gear.find((item) => item.id === "gear:adapter");
  assert.equal(adapter?.claims.reduce((sum, claim) => sum + claim.qty, 0), 3);
});
