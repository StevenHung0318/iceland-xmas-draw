import assert from "node:assert/strict";
import test from "node:test";

import { noteLink } from "./format";
import { PLAN_CATEGORIES, TIME_SLOTS } from "./trip-data";

test("a note link is pulled out so the row can show an icon", () => {
  assert.deepEqual(noteLink(null), { text: "", href: null });
  assert.deepEqual(noteLink("聖誕老人村"), { text: "聖誕老人村", href: null });
  assert.deepEqual(noteLink("https://example.com/aurora"), { text: "", href: "https://example.com/aurora" });
  assert.deepEqual(noteLink("地圖 https://example.com/map."), { text: "地圖", href: "https://example.com/map" });
});

test("itinerary times are half-hour slots and lodging is not a plan category", () => {
  assert.equal(TIME_SLOTS.length, 48);
  assert.equal(TIME_SLOTS[0], "00:00");
  assert.equal(TIME_SLOTS[1], "00:30");
  assert.equal(TIME_SLOTS.at(-1), "23:30");
  assert.equal(TIME_SLOTS.includes("09:15"), false);
  assert.equal(PLAN_CATEGORIES.includes("住宿" as never), false);
});
