import assert from "node:assert/strict";
import test from "node:test";

import { conditionLabel, forecastForDate, forecastFromMeteo, localHourStamp, nightCloudFor, skyKind, upcomingHours } from "./weather";

test("weather words stay in Celsius-friendly Traditional Chinese", () => {
  assert.equal(conditionLabel(0), "晴");
  assert.equal(conditionLabel(71), "雪");
  assert.equal(conditionLabel(63), "雨");
  assert.equal(conditionLabel(null), "尚無");
  assert.equal(skyKind(2), "part");
  assert.equal(skyKind(95), "storm");
});

test("hourly strip starts at the local hour and stays in Celsius numbers", () => {
  assert.equal(localHourStamp(Date.parse("2026-12-13T14:10:00.000Z"), 2 * 3600), "2026-12-13T16");
  const hours = upcomingHours(
    ["2026-12-13T15:00", "2026-12-13T16:00", "2026-12-13T17:00"],
    [-11.2, -12.6, null],
    [71, 3, 0],
    [40, 0, 10],
    "2026-12-13T16",
  );
  assert.equal(hours.length, 2);
  assert.equal(hours[0]?.label, "現在");
  assert.equal(hours[0]?.tempC, -13);
  assert.equal(hours[0]?.code, 3);
  assert.equal(hours[1]?.label, "17");
  assert.equal(hours[1]?.tempC, null);
});

test("a forecast reads today's high, low, and the next hours", () => {
  const forecast = forecastFromMeteo("rovaniemi", {
    utc_offset_seconds: 2 * 3600,
    current: { temperature_2m: -11.4, apparent_temperature: -16.2, weather_code: 71, wind_speed_10m: 7.2, precipitation: 0.4 },
    hourly: {
      time: ["2026-12-13T15:00", "2026-12-13T16:00"],
      temperature_2m: [-10, -11],
      weather_code: [71, 73],
      precipitation_probability: [30, 55],
    },
    daily: {
      time: ["2026-12-13"],
      temperature_2m_max: [-8.2],
      temperature_2m_min: [-15.6],
      sunrise: ["2026-12-13T10:48"],
      sunset: ["2026-12-13T13:02"],
    },
  }, Date.parse("2026-12-13T14:10:00.000Z"));
  assert.equal(forecast.tempC, -11);
  assert.equal(forecast.condition, "雪");
  assert.equal(forecast.highC, -8);
  assert.equal(forecast.lowC, -16);
  assert.equal(forecast.feelsC, -16);
  assert.equal(forecast.wind, 7);
  assert.equal(forecast.sunrise, "10:48");
  assert.equal(forecast.sunset, "13:02");
  assert.equal(forecast.hours[0]?.label, "現在");
  assert.equal(forecast.hours[0]?.tempC, -11);
});

test("a selected trip day uses that date, and a date past the file falls back", () => {
  const block = {
    utc_offset_seconds: 2 * 3600,
    current: { temperature_2m: -4, weather_code: 0 },
    hourly: {
      time: ["2026-12-22T08:00", "2026-12-22T14:00", "2026-12-22T21:00", "2026-12-23T01:00"],
      temperature_2m: [-12, -8, -15, -16],
      weather_code: [3, 71, 71, 73],
      precipitation_probability: [10, 40, 20, 30],
      cloud_cover: [80, 40, 20, 10],
    },
    daily: {
      time: ["2026-12-22"],
      temperature_2m_max: [-6],
      temperature_2m_min: [-18],
      sunrise: ["2026-12-22T09:48"],
      sunset: ["2026-12-22T13:40"],
    },
  };
  const picked = forecastForDate("rovaniemi", block, "2026-12-22", Date.parse("2026-12-13T04:00:00.000Z"));
  assert.equal(picked.limited, false);
  assert.equal(picked.shownDate, "2026-12-22");
  assert.equal(picked.forecast.tempC, -8);
  assert.equal(picked.forecast.condition, "雪");
  assert.equal(picked.forecast.hours[0]?.label, "08");
  assert.equal(nightCloudFor(block.hourly.time, block.hourly.cloud_cover, "2026-12-22"), 15);
  const later = forecastForDate("rovaniemi", block, "2027-01-02", Date.parse("2026-12-13T04:00:00.000Z"));
  assert.equal(later.limited, true);
  assert.equal(later.shownDate, "2026-12-22");
});
