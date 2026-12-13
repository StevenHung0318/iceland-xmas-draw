import assert from "node:assert/strict";
import test from "node:test";

import { daySectionTitle, sleepsOvernight, uniqueTripDates } from "./trip-data";
import { flightDeck, flightDetailsOpen, initialTripDate, OUTBOUND_ARRIVAL_AT, placeOnDate, RETURN_ARRIVAL_AT, RETURN_OPEN_AT, surpriseTabsVisible, tripFocus, tripPhase } from "./trip-phase";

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

test("the flight card stays open outbound, collapses mid-trip, and reopens before the flight home", () => {
  assert.equal(flightDeck(Date.parse("2026-12-13T04:00:00.000Z")).mode, "outbound");
  assert.equal(flightDeck(Date.parse("2026-12-13T04:00:00.000Z")).tab, "out");
  assert.equal(flightDeck(OUTBOUND_ARRIVAL_AT - 1).mode, "outbound");
  assert.equal(flightDeck(OUTBOUND_ARRIVAL_AT).mode, "collapsed");
  assert.equal(flightDeck(Date.parse("2026-12-28T12:00:00.000Z")).mode, "collapsed");
  assert.equal(flightDeck(RETURN_OPEN_AT - 1).mode, "collapsed");
  assert.equal(flightDeck(RETURN_OPEN_AT).mode, "return");
  assert.equal(flightDeck(RETURN_OPEN_AT).tab, "back");
  assert.equal(flightDeck(Date.parse("2027-01-04T08:00:00.000Z")).mode, "return");
  assert.equal(flightDeck(RETURN_ARRIVAL_AT).mode, "done");
  assert.equal(flightDetailsOpen("outbound"), false);
  assert.equal(flightDetailsOpen("collapsed"), false);
  assert.equal(flightDetailsOpen("return"), true);
  assert.equal(flightDetailsOpen("done"), false);
});

test("each itinerary day points at the city the group is in", () => {
  assert.equal(placeOnDate("2026-12-20").id, "taipei");
  assert.equal(placeOnDate("2026-12-20").aurora, false);
  assert.equal(placeOnDate("2026-12-22").name, "羅瓦涅米");
  assert.equal(placeOnDate("2026-12-26").id, "reykjavik");
  assert.equal(placeOnDate("2026-12-29").id, "thingvellir");
  assert.equal(placeOnDate("2026-12-30", [{ date: "2026-12-30", text: "冰河湖散步" }]).id, "jokulsarlon");
  assert.equal(placeOnDate("2027-01-04").id, "reykjavik");
  assert.equal(placeOnDate("2027-01-05").id, "taipei");
  assert.equal(placeOnDate("2027-01-05").aurora, false);
});

test("only nights on the ground get an accommodation block", () => {
  assert.equal(sleepsOvernight("2026-12-20"), false);
  assert.equal(sleepsOvernight("2026-12-21"), true);
  assert.equal(sleepsOvernight("2026-12-26"), true);
  assert.equal(sleepsOvernight("2027-01-03"), true);
  assert.equal(sleepsOvernight("2027-01-04"), false);
  assert.equal(sleepsOvernight("2027-01-05"), false);
  const nights = uniqueTripDates().filter((date) => sleepsOvernight(date));
  assert.equal(nights.length, 14);
});

test("letters and the recap stay hidden until the finale, except in preview", () => {
  assert.equal(surpriseTabsVisible(false, false), false);
  assert.equal(surpriseTabsVisible(false, true), true);
  assert.equal(surpriseTabsVisible(true, false), true);
});
