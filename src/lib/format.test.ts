import assert from "node:assert/strict";
import test from "node:test";

import { noteLink } from "./format";
import { FLIGHT_GROUPS, PLAN_CATEGORIES, TIME_SLOTS } from "./trip-data";

test("a note link is pulled out so the row can show an icon", () => {
  assert.deepEqual(noteLink(null), { text: "", href: null });
  assert.deepEqual(noteLink("聖誕老人村"), { text: "聖誕老人村", href: null });
  assert.deepEqual(noteLink("https://example.com/aurora"), { text: "", href: "https://example.com/aurora" });
  assert.deepEqual(noteLink("地圖 https://example.com/map."), { text: "地圖", href: "https://example.com/map" });
});

test("the flight home shows the London stop on the route", () => {
  const home = FLIGHT_GROUPS.find((group) => group.title.startsWith("回程"));
  const hop = FLIGHT_GROUPS.find((group) => group.title.startsWith("中段"));
  assert.equal(home?.legs[0]?.via, "經倫敦轉機");
  assert.equal(home?.legs[0]?.pills.some((pill) => pill.text === "領取並重新托運行李"), true);
  assert.equal(FLIGHT_GROUPS[0]?.title, "去程 12/20–12/21 · 臺灣 → 芬蘭");
  assert.equal(hop?.title, "中段 12/26 · 芬蘭 → 冰島");
  assert.equal(home?.title, "回程 2027/01/04 · 冰島 → 臺灣");
  assert.equal(FLIGHT_GROUPS[0]?.legs.every((leg) => !leg.via), true);
});

test("itinerary times are half-hour slots and lodging is not a plan category", () => {
  assert.equal(TIME_SLOTS.length, 48);
  assert.equal(TIME_SLOTS[0], "00:00");
  assert.equal(TIME_SLOTS[1], "00:30");
  assert.equal(TIME_SLOTS.at(-1), "23:30");
  assert.equal(TIME_SLOTS.includes("09:15"), false);
  assert.deepEqual([...PLAN_CATEGORIES], ["景點", "吃飯", "交通"]);
});
