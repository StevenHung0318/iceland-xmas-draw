import assert from "node:assert/strict";
import test from "node:test";

import { noteLink } from "./format";
import { FLIGHT_GROUPS, mergeSeededStays, PLAN_CATEGORIES, SEEDED_STAYS, TIME_SLOTS, TRIP_NAME, tripDateSpan } from "./trip-data";

test("a note link is pulled out so the row can show an icon", () => {
  assert.deepEqual(noteLink(null), { text: "", href: null });
  assert.deepEqual(noteLink("聖誕老人村"), { text: "聖誕老人村", href: null });
  assert.deepEqual(noteLink("https://example.com/aurora"), { text: "", href: "https://example.com/aurora" });
  assert.deepEqual(noteLink("地圖 https://example.com/map."), { text: "地圖", href: "https://example.com/map" });
});

test("the Helsinki hop and the flight home list each sector", () => {
  const home = FLIGHT_GROUPS.find((group) => group.title.startsWith("回程"));
  const hop = FLIGHT_GROUPS.find((group) => group.title.startsWith("中段"));
  assert.equal(FLIGHT_GROUPS[0]?.title, "去程 12/20–12/21 · 臺灣 → 芬蘭");
  assert.equal(hop?.title, "中段 12/26 · 芬蘭 → 冰島");
  assert.equal(hop?.legs[0]?.carrier, "芬蘭航空 AY993");
  assert.equal(hop?.legs[0]?.depart.code, "HEL");
  assert.equal(hop?.legs[0]?.arrive.code, "KEF");
  assert.equal(hop?.legs[0]?.arrive.place, "凱夫拉維克");
  assert.equal(hop?.legs[0]?.pills.some((pill) => pill.text === "直飛"), true);
  assert.equal(home?.title, "回程 2027/01/04–01/05 · 冰島 → 臺灣");
  assert.deepEqual(
    home?.legs.map((leg) => [leg.depart.code, leg.arrive.code, leg.carrier]),
    [
      ["KEF", "LGW", "冰島航空 FI470"],
      ["LGW", "DXB", "阿聯酋 EK016"],
      ["DXB", "TPE", "阿聯酋 EK366"],
    ],
  );
  assert.equal(home?.legs[1]?.depart.when, "1/4 13:40");
  assert.equal(home?.legs[1]?.arrive.when, "1/5 00:40");
  assert.equal(home?.legs.every((leg) => !leg.via), true);
  assert.match(home?.legs[0]?.warn ?? "", /2 小時 45 分/);
  assert.match(home?.legs[0]?.warn ?? "", /EK016/);
  assert.match(home?.legs[0]?.warn ?? "", /UK ETA/);
  assert.equal(FLIGHT_GROUPS[0]?.legs.every((leg) => !leg.via), true);
});

test("the Hekla stay is prefilled until it is removed", () => {
  const stay = SEEDED_STAYS[0];
  assert.equal(stay?.date, "2027-01-02");
  assert.equal(stay?.category, "住宿");
  assert.ok(stay);
  assert.equal(mergeSeededStays<{ id: string; title?: string }>([], undefined).some((stop) => stop.id === stay.id), true);
  assert.equal(mergeSeededStays<{ id: string }>([], [stay.id]).some((stop) => stop.id === stay.id), false);
  const saved = { id: stay.id, title: "改過的小屋" };
  assert.equal(mergeSeededStays([saved], undefined)[0]?.title, "改過的小屋");
});

test("the entry screen names the trip from the itinerary dates", () => {
  assert.equal(TRIP_NAME, "北歐冰島之旅");
  assert.equal(tripDateSpan(), "2026/12/20 – 2027/1/5");
});

test("itinerary times are half-hour slots and lodging is not a plan category", () => {
  assert.equal(TIME_SLOTS.length, 48);
  assert.equal(TIME_SLOTS[0], "00:00");
  assert.equal(TIME_SLOTS[1], "00:30");
  assert.equal(TIME_SLOTS.at(-1), "23:30");
  assert.equal(TIME_SLOTS.includes("09:15"), false);
  assert.deepEqual([...PLAN_CATEGORIES], ["景點", "吃飯", "交通"]);
});
