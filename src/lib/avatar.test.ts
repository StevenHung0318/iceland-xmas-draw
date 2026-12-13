import assert from "node:assert/strict";
import test from "node:test";

import { isAvatarData, isMemoryPhoto, personColor, personInitial } from "./avatar";

function dataUrl(kind: "jpeg" | "webp" | "gif", bytes: number): string {
  const b64 = "A".repeat(Math.ceil(bytes / 0.75));
  return `data:image/${kind};base64,${b64}`;
}

test("avatar data urls must be jpeg or webp and stay under 40KB", () => {
  assert.equal(isAvatarData(dataUrl("jpeg", 1000)), true);
  assert.equal(isAvatarData(dataUrl("webp", 1000)), true);
  assert.equal(isAvatarData(dataUrl("gif", 1000)), false);
  assert.equal(isAvatarData(dataUrl("jpeg", 50_000)), false);
  assert.equal(isAvatarData("not-an-image"), false);
});

test("memory photos allow a larger jpeg than avatars", () => {
  assert.equal(isMemoryPhoto(dataUrl("jpeg", 180_000)), true);
  assert.equal(isMemoryPhoto(dataUrl("jpeg", 220_000)), false);
});

test("initials and colors are stable", () => {
  assert.equal(personInitial("小雪"), "小");
  assert.equal(personColor("小雪"), personColor("小雪"));
  assert.notEqual(personColor("小雪"), personColor("阿凱"));
});
