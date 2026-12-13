import assert from "node:assert/strict";
import test from "node:test";

import { daySectionTitle, uniqueTripDates } from "./trip-data";
import { initialTripDate, surpriseTabsVisible, tripFocus, tripPhase } from "./trip-phase";

test("countdown runs until 2026-12-20 23:00 Taipei", () => {
  const phase = tripPhase(Date.parse("2026-12-20T14:59:00.000Z"));
  assert.equal(phase.kind, "countdown");
  if (phase.kind !== "countdown") return;
  assert.equal(phase.days, 0);
  assert.equal(phase.hours, 0);
  assert.equal(phase.minutes, 1);
  assert.equal(phase.seconds, 0);
});

test("departure evening is trip day 1 and 1/5 is day 17", () => {
  const start = tripPhase(Date.parse("2026-12-20T15:00:00.000Z"));
  assert.deepEqual(start, { kind: "traveling", day: 1 });
  const last = tripPhase(Date.parse("2027-01-05T04:00:00.000Z"));
  assert.deepEqual(last, { kind: "traveling", day: 17 });
});

test("the morning after 1/5 closes the trip", () => {
  assert.deepEqual(tripPhase(Date.parse("2027-01-05T16:00:00.000Z")), { kind: "done" });
});

test("the trip tab leads with the place for that Taipei day", () => {
  assert.equal(tripFocus(Date.parse("2026-12-13T04:00:00.000Z")).kind, "pretrip");
  assert.equal(tripFocus(Date.parse("2026-12-13T04:00:00.000Z")).placeId, "rovaniemi");
  assert.equal(tripFocus(Date.parse("2026-12-22T04:00:00.000Z")).kind, "finland");
  assert.equal(tripFocus(Date.parse("2026-12-26T04:00:00.000Z")).flight, "mid");
  assert.equal(tripFocus(Date.parse("2026-12-29T04:00:00.000Z")).placeId, "thingvellir");
  assert.equal(tripFocus(Date.parse("2026-12-30T04:00:00.000Z"), [{ date: "2026-12-30", text: "冰河湖散步" }]).placeId, "jokulsarlon");
  assert.equal(tripFocus(Date.parse("2027-01-04T04:00:00.000Z")).flight, "return");
  assert.equal(tripFocus(Date.parse("2027-01-05T04:00:00.000Z")).kind, "home");
});

test("the day switcher has 17 unique days and starts on day 1 before departure", () => {
  const dates = uniqueTripDates();
  assert.equal(dates.length, 17);
  assert.equal(new Set(dates).size, 17);
  assert.equal(dates[0], "2026-12-20");
  assert.equal(dates[16], "2027-01-05");
  assert.equal(dates.filter((date) => date === "2026-12-26").length, 1);
  assert.equal(daySectionTitle("2026-12-20"), "出發");
  assert.equal(daySectionTitle("2026-12-22"), "芬蘭段");
  assert.equal(daySectionTitle("2026-12-26"), "轉場");
  assert.equal(daySectionTitle("2026-12-30"), "冰島段");
  assert.equal(initialTripDate(Date.parse("2026-12-13T04:00:00.000Z")), "2026-12-20");
  assert.equal(initialTripDate(Date.parse("2026-12-22T04:00:00.000Z")), "2026-12-22");
});

test("letters and the recap stay hidden until the finale, except in preview", () => {
  assert.equal(surpriseTabsVisible(false, false), false);
  assert.equal(surpriseTabsVisible(false, true), true);
  assert.equal(surpriseTabsVisible(true, false), true);
});
