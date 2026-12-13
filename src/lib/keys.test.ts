import assert from "node:assert/strict";
import test from "node:test";

import { giftRoomRedisKey, isPreviewMode, tripRedisKey, withPrefix } from "./keys";

test("an empty prefix keeps the production gift-exchange key", () => {
  const env = {};
  assert.equal(giftRoomRedisKey("ICELND", env), "santa:room:ICELND");
  assert.equal(tripRedisKey(env), "santa:trip");
  assert.equal(withPrefix("santa:room:ICELND", env), "santa:room:ICELND");
  assert.equal(isPreviewMode(env), false);
  assert.equal(isPreviewMode({ REDIS_KEY_PREFIX: "" }), false);
});

test("a preview prefix is applied to the gift key and every trip key", () => {
  const env = { REDIS_KEY_PREFIX: "preview:" };
  assert.equal(giftRoomRedisKey("ICELND", env), "preview:santa:room:ICELND");
  assert.equal(tripRedisKey(env), "preview:santa:trip");
  assert.equal(withPrefix("santa:blob", env), "preview:santa:blob");
  assert.equal(isPreviewMode(env), true);
});

test("prefix helpers read the live process environment when none is passed", () => {
  assert.equal(withPrefix("santa:trip"), withPrefix("santa:trip", process.env));
  assert.equal(isPreviewMode(), isPreviewMode(process.env));
});
