import assert from "node:assert/strict";
import test from "node:test";

import { formatCelsius } from "./format";
import { auroraDetail, chaseLine, cloudWord, firstNightCloud, forecastPeak, kpInWindow, kpVerdict, latestKp, LIVE_TTL_MS, openMeteoParams, roadVerdict, viewingChance } from "./live";

test("Kp verdicts use plain Traditional Chinese", () => {
  assert.equal(kpVerdict(1.2), "平靜");
  assert.equal(kpVerdict(3.7), "中等極光活動");
  assert.equal(kpVerdict(6), "強烈極光活動");
});

test("latest Kp reads the last numeric row and ignores the header", () => {
  const payload = [["time_tag", "Kp"], ["2026-12-13 00:00:00", "2.00"], ["2026-12-13 03:00:00", "3.67"]];
  assert.equal(latestKp(payload), 3.7);
  assert.equal(latestKp([{ time_tag: "2026-12-13T09:00:00", Kp: 0 }]), 0);
  assert.equal(latestKp([]), null);
});

test("forecast peak stays inside the requested window", () => {
  const now = Date.parse("2026-12-13T18:00:00.000Z");
  const payload = [
    ["time_tag", "kp"],
    ["2026-12-13 15:00:00", "2"],
    ["2026-12-13 21:00:00", "4.2"],
    ["2026-12-20 00:00:00", "9"],
  ];
  assert.equal(forecastPeak(payload, now, 18), 4.2);
});

test("road lights distinguish calm, gusts, ice, and dangerous weather", () => {
  assert.equal(roadVerdict({ tempC: 2, gust: 4, snowfall: 0, precip: 0, visibility: 10000 }).level, "green");
  assert.equal(roadVerdict({ tempC: 3, gust: 13, snowfall: 0, precip: 0, visibility: 8000 }).detail, "強陣風注意開車門");
  assert.equal(roadVerdict({ tempC: -2, gust: 3, snowfall: 0, precip: 0.4, visibility: 9000 }).detail, "路面可能結冰請放慢車速");
  assert.equal(roadVerdict({ tempC: -4, gust: 22, snowfall: 2, precip: 1, visibility: 400 }).title, "天氣惡劣／能見度低");
  assert.equal(roadVerdict({ tempC: 1, gust: 4, snowfall: 0, precip: 0, visibility: 500 }).level, "red");
});

test("tonight cloud uses the first 21:00–03:00 block", () => {
  const times = ["2026-12-13T15:00", "2026-12-13T21:00", "2026-12-13T23:00", "2026-12-14T01:00", "2026-12-14T21:00"];
  const covers = [10, 20, 40, 30, 90];
  assert.equal(firstNightCloud(times, covers), 30);
  assert.equal(cloudWord(22), "晴朗");
  assert.equal(cloudWord(85), "厚雲");
});

test("viewing chance stays plain and honest", () => {
  const thick = viewingChance(5, 90);
  assert.ok(thick.percent !== null && thick.percent >= 5 && thick.percent <= 15);
  assert.match(thick.advice, /安心睡/);
  const partial = viewingChance(4, 60);
  assert.ok(partial.percent !== null && partial.percent >= 15 && partial.percent <= 50);
  assert.match(partial.advice, /碰碰運氣/);
  const clear = viewingChance(4, 8);
  assert.ok(clear.percent !== null && clear.percent >= 45 && clear.percent <= 95);
  assert.match(clear.advice, /追光/);
  assert.match(clear.sky, /天空晴朗/);
  const quiet = viewingChance(0.4, 0);
  assert.match(quiet.advice, /太陽活動偏弱/);
  for (const view of [thick, partial, clear, quiet]) {
    assert.equal(JSON.stringify(view).includes("Kp"), false);
  }
});

test("Kp outside the selected night is not reused", () => {
  const payload = [
    ["time_tag", "Kp"],
    ["2026-12-14 18:00:00", "1.33"],
    ["2026-12-21 19:00:00", "5.00"],
  ];
  const night = Date.parse("2026-12-21T19:00:00Z");
  assert.equal(kpInWindow(payload, night - 3600_000, night + 3600_000), 5);
  assert.equal(kpInWindow(payload, Date.parse("2026-12-28T00:00:00Z"), Date.parse("2026-12-28T06:00:00Z")), null);
  assert.equal(LIVE_TTL_MS, 60 * 60 * 1000);
});

test("temperatures are requested and labeled in Celsius", () => {
  const params = openMeteoParams();
  assert.equal(params.get("temperature_unit"), "celsius");
  assert.equal(params.get("wind_speed_unit"), "ms");
  assert.equal(params.get("hourly")?.includes("temperature_2m"), true);
  assert.equal(params.get("hourly")?.includes("precipitation_probability"), true);
  assert.equal(params.get("daily")?.includes("temperature_2m_max"), true);
  assert.equal(params.get("temperature_unit")?.includes("fahrenheit"), false);
  assert.equal(formatCelsius(-11), "-11°C");
  assert.equal(formatCelsius(0.4), "0°C");
  assert.equal(formatCelsius(3.6), "4°C");
});

test("aurora detail keeps Kp and cloud off the main sentence", () => {
  const detail = auroraDetail(3.7, 12);
  assert.equal(detail.kp, "NOAA Kp 3.7");
  assert.equal(detail.cloud, "雲量 12%");
  assert.equal(detail.note.includes("穿暖出門"), false);
  assert.equal(auroraDetail(null, null).kp, "NOAA Kp 尚無");
});

test("chase line prefers a clear sky and tells you to stay in when it is overcast", () => {
  assert.match(chaseLine(3.7, 22, "Vík"), /追光機會高/);
  assert.match(chaseLine(4, 85, "雷克雅維克"), /泡溫泉/);
});
