import assert from "node:assert/strict";
import test from "node:test";

import type { Stop } from "./hub-types";
import { itineraryModelSchema } from "./itinerary-ai";
import {
  IMPORT_MAX_CHARS,
  ITINERARY_MODELS,
  QUOTA_MESSAGE,
  RETRY_MESSAGE,
  UNSET_TIME,
  DUPLICATE_TIME_MESSAGE,
  applyGate,
  buildImportedTrip,
  duplicateItemCount,
  hasTimeClash,
  isChosenTime,
  diffImportDays,
  importBlockReason,
  imageMissNote,
  importSummary,
  itineraryPrompt,
  readItinerarySources,
  mapItineraryFailure,
  modelDaysToDrafts,
  nextImportHits,
  orderDayStops,
  readClock,
  readItineraryText,
  stripInventedTimes,
  resolveTripDate,
  stripItineraryPII,
  visibleStops,
  type ImportDayDraft,
} from "./itinerary-import";
import { placeOnDate } from "./trip-phase";
import { uniqueTripDates } from "./trip-data";

const FIXTURE = `有沒有可能我直接輸入這一段他自己偵測行程排好 我可能檢查一下修改就好
21晚上8.15抵達羅瓦涅米
入住2 bedroom apartment near by Santa Claus village
地址 Virvatie 1, 96910 Rovaniemi, 芬蘭
22睡飽附近晃
23雪上摩托車
24馴鹿雪橇
25退房搭北極特快（下午5.52）
26下午3.20搭機下午5.15抵達冰島
領完車（接駁車特別注意車身有Lava標誌）預計開5個小時車入住 G19 Boutique Apartments（地址 Gránufélagsgata 19, 600 Akureyri, 冰島）
27就在亞庫來利小鎮玩（愛心紅綠燈）
28
29
30
31哈爾格林姆教堂跨年看煙火
1/1我覺得可以這天泡藍湖溫泉（因為在教堂跟冰屋的中間剛好順向）
1/2入住冰屋 ÖÖD Hekla Horizon
1/3退房看飛機殘骸跟視力小屋就回程到機場附近過夜（小屋到機場3小時）
1/4早上7.40搭機回國
以上 28-30 看怎麼安排插一天冰川健走`;

const MODEL = {
  days: [
    {
      date: "21",
      city: "羅瓦涅米",
      stayName: "Santa Claus village 公寓",
      stayAddress: "Virvatie 1, 96910 Rovaniemi, 芬蘭",
      stayTime: null,
      uncertain: true,
      activities: [],
      transport: [{ title: "抵達羅瓦涅米", time: "晚上 8.15", note: "訂位編號 ABC123 電話 +358 40 123 4567", uncertain: true }],
    },
    {
      date: "2026-12-22",
      city: "羅瓦涅米",
      stayName: null,
      stayAddress: null,
      stayTime: null,
      activities: [{ title: "附近晃", time: null, note: null }],
      transport: [],
    },
    { date: "2026-12-28", city: null, stayName: null, stayAddress: null,
      stayTime: null, activities: [], transport: [] },
    { date: "2026-12-29", city: null, stayName: null, stayAddress: null,
      stayTime: null, activities: [], transport: [] },
    { date: "2026-12-30", city: null, stayName: null, stayAddress: null,
      stayTime: null, activities: [], transport: [] },
    {
      date: "2026-12-25",
      city: "羅瓦涅米",
      stayName: null,
      stayAddress: null,
      stayTime: null,
      activities: [{ title: "退房", time: null, note: null }],
      transport: [{ title: "北極特快", time: "下午 5.52", note: null, uncertain: true }],
    },
    {
      date: "2026-12-26",
      city: "阿克雷里",
      stayName: "G19 Boutique Apartments",
      stayAddress: "Gránufélagsgata 19, 600 Akureyri, 冰島",
      stayTime: null,
      activities: [],
      transport: [
        { title: "搭機前往冰島", time: "15:20", note: "PIN 1357", uncertain: true },
        { title: "抵達冰島", time: "17:15", note: "車身有 Lava 標誌", uncertain: true },
      ],
    },
    {
      date: "2027-01-02",
      city: "冰島",
      stayName: "冰屋 ÖÖD Hekla Horizon",
      stayAddress: null,
      stayTime: null,
      activities: [],
      transport: [],
    },
    {
      date: "1/4",
      city: null,
      stayName: null,
      stayAddress: null,
      stayTime: null,
      activities: [],
      transport: [{ title: "搭機回國", time: "早上 7.40", note: null, uncertain: true }],
    },
  ],
};

function stop(partial: Partial<Stop> & Pick<Stop, "date" | "title">): Stop {
  return {
    id: partial.id ?? "stop-1",
    date: partial.date,
    title: partial.title,
    time: partial.time ?? null,
    note: partial.note ?? null,
    category: partial.category ?? "景點",
    ...(partial.address ? { address: partial.address } : {}),
  };
}

test("schema accepts the fixture-shaped model output and drops empty days", () => {
  const parsed = itineraryModelSchema.safeParse(MODEL);
  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  const drafts = modelDaysToDrafts(parsed.data, uniqueTripDates());
  const dates = drafts.map((day) => day.date);
  assert.equal(dates.includes("2026-12-28"), false);
  assert.equal(dates.includes("2026-12-29"), false);
  assert.equal(dates.includes("2026-12-30"), false);
  assert.equal(dates.includes("2026-12-21"), true);
  const arrival = drafts.find((day) => day.date === "2026-12-21");
  assert.equal(arrival?.dateUncertain, true);
  assert.equal(arrival?.stops.some((item) => item.category === "住宿" && item.address?.includes("96910")), true);
  assert.equal(JSON.stringify(arrival).includes("ABC123"), false);
  assert.equal(JSON.stringify(arrival).includes("+358"), false);
  assert.equal(JSON.stringify(arrival).includes("96910"), true);
  const train = drafts.find((day) => day.date === "2026-12-25")?.stops.find((item) => item.title === "北極特快");
  assert.equal(train?.time, "17:52");
  assert.equal(train?.needsConfirm, true);
  const home = drafts.find((day) => day.date === "2027-01-04")?.stops[0];
  assert.equal(home?.time, "07:40");
  assert.equal(home?.needsConfirm, true);
  const iceland = drafts.find((day) => day.date === "2026-12-26");
  assert.equal(iceland?.stops.some((item) => item.address?.includes("G19") || item.title.includes("G19")), true);
  assert.equal(JSON.stringify(iceland).includes("1357"), false);
  assert.equal(JSON.stringify(iceland).includes("Lava"), true);
  assert.equal(JSON.stringify(drafts).includes("冰川"), false);
});

test("spoken clocks stay exact and day-only dates are flagged", () => {
  assert.deepEqual(readClock("晚上 8.15"), { time: "20:15", uncertain: true });
  assert.deepEqual(readClock("下午 5.52"), { time: "17:52", uncertain: true });
  assert.deepEqual(readClock("早上 7.40"), { time: "07:40", uncertain: true });
  assert.deepEqual(readClock("18:30"), { time: "18:30", uncertain: false });
  const dates = uniqueTripDates();
  assert.deepEqual(resolveTripDate("21", dates), { date: "2026-12-21", uncertain: true });
  assert.deepEqual(resolveTripDate("1/4", dates), { date: "2027-01-04", uncertain: false });
  assert.equal(resolveTripDate("2026-12-21", dates)?.uncertain, false);
});

test("pii stripping keeps street numbers and drops secrets", () => {
  assert.equal(stripItineraryPII("Virvatie 1, 96910 Rovaniemi"), "Virvatie 1, 96910 Rovaniemi");
  assert.equal(stripItineraryPII("G19 Boutique Apartments"), "G19 Boutique Apartments");
  assert.equal(stripItineraryPII("訂位編號 ABC123").includes("ABC123"), false);
  assert.equal(stripItineraryPII("PIN 1357").includes("1357"), false);
  assert.equal(stripItineraryPII("電話 +358 40 123 4567").includes("358"), false);
});

test("mocked model maps the pasted fixture, retries once, and hides the model from the result", async () => {
  const calls: string[] = [];
  const drafts = await readItineraryText(FIXTURE, uniqueTripDates(), async (model, prompt) => {
    calls.push(model);
    assert.equal(prompt.includes("羅瓦涅米"), true);
    assert.equal(prompt.includes("不要發明"), true);
    assert.equal(prompt.includes("gemini"), false);
    assert.equal(prompt.includes("sk-"), false);
    if (model === ITINERARY_MODELS.primary) throw new Error("No object generated");
    return MODEL;
  });
  assert.deepEqual(calls, [ITINERARY_MODELS.primary, ITINERARY_MODELS.retry]);
  assert.equal(JSON.stringify(drafts).includes("gemini"), false);
  assert.equal(drafts.some((day) => day.date === "2026-12-21"), true);
});

test("a free-tier model refusal retries the other model instead of the credit message", async () => {
  const calls: string[] = [];
  const denied = Object.assign(new Error("This model is not available on the free tier"), { statusCode: 403 });
  const drafts = await readItineraryText("21 到羅瓦涅米", uniqueTripDates(), async (model) => {
    calls.push(model);
    if (model === ITINERARY_MODELS.primary) throw denied;
    return { days: [] };
  });
  assert.deepEqual(calls, [ITINERARY_MODELS.primary, ITINERARY_MODELS.retry]);
  assert.deepEqual(drafts, []);
  assert.equal(mapItineraryFailure(denied), RETRY_MESSAGE);
});

test("quota errors do not retry and use the credit message", async () => {
  const calls: string[] = [];
  const failure = Object.assign(new Error("insufficient credits"), { statusCode: 402 });
  await assert.rejects(
    () => readItineraryText("21 到羅瓦涅米", uniqueTripDates(), async (model) => {
      calls.push(model);
      throw failure;
    }),
    (error: Error) => error.message === QUOTA_MESSAGE,
  );
  assert.deepEqual(calls, [ITINERARY_MODELS.primary]);
  assert.equal(mapItineraryFailure(failure), QUOTA_MESSAGE);
  assert.equal(mapItineraryFailure(new Error("socket")), RETRY_MESSAGE);
});

test("a second parse failure keeps the friendly retry message", async () => {
  await assert.rejects(
    () => readItineraryText("21 到羅瓦涅米", uniqueTripDates(), async () => ({ nope: true })),
    (error: Error) => error.message === RETRY_MESSAGE,
  );
  await assert.rejects(() => readItineraryText("   ", uniqueTripDates(), async () => MODEL), /請先貼上行程或上傳照片/);
  const photo = await readItineraryText("", uniqueTripDates(), async (_model, prompt) => {
    assert.match(prompt, /請只讀照片/);
    assert.match(prompt, /照片上看得到的時刻要照抄/);
    assert.match(prompt, /同一個標題只輸出一筆/);
    return {
      days: [{
        date: "2026-12-23",
        city: "Rovaniemi",
        stayName: "Santa Claus village",
        stayAddress: "Virvatie 1",
        stayTime: null,
        activities: [{ title: "雪上摩托車", time: "14:00", note: null }],
        transport: [],
      }],
    };
  }, { hasImages: true });
  const photoDay = photo.find((day) => day.date === "2026-12-23");
  assert.equal(photoDay?.stops.some((stop) => stop.title === "雪上摩托車" && stop.time === "14:00"), true);
  assert.equal(photoDay?.stops.some((stop) => stop.category === "住宿" && stop.time == null), true);
  const prompts: string[] = [];
  const both = await readItinerarySources("", uniqueTripDates(), 3, async (_model, prompt, imageIndex) => {
    prompts.push(prompt);
    assert.equal(prompt.includes(`第 ${(imageIndex ?? 0) + 1} 張`), true);
    assert.match(prompt, /每一張都要讀/);
    if (imageIndex === 0) {
      return { days: [{ date: "2026-12-23", city: null, stayName: "Santa Claus village", stayAddress: "Virvatie 1", stayTime: null, activities: [{ title: "雪上摩托車", time: "14:00", note: null }], transport: [] }] };
    }
    if (imageIndex === 1) {
      return { days: [{ date: "2026-12-24", city: null, stayName: null, stayAddress: null, stayTime: null, activities: [{ title: "温泉", time: null, note: null }], transport: [] }] };
    }
    return { days: [] };
  });
  assert.equal(prompts.length, 3);
  assert.equal(imageMissNote(2), "第 2 張圖片沒有辨識到行程");
  assert.deepEqual(both.missed, [3]);
  const snow = both.days.find((day) => day.date === "2026-12-23");
  const spring = both.days.find((day) => day.date === "2026-12-24");
  assert.equal(snow?.stops.some((stop) => stop.title === "雪上摩托車" && stop.time === "14:00"), true);
  assert.equal(spring?.stops.some((stop) => stop.title === "溫泉" && stop.category === "溫泉" && stop.time == null), true);
  await assert.rejects(
    () => readItineraryText("x".repeat(IMPORT_MAX_CHARS + 1), uniqueTripDates(), async () => MODEL),
    /文字太長/,
  );
});

test("a checked day merges saved rows with new ones and leaves other days alone", () => {
  const existing = [
    stop({ id: "old-21", date: "2026-12-21", title: "舊行程", category: "景點", time: "09:30" }),
    stop({ id: "old-22", date: "2026-12-22", title: "超市", category: "吃飯", time: "12:00" }),
  ];
  const drafts: ImportDayDraft[] = [
    {
      date: "2026-12-21",
      city: "羅瓦涅米",
      dateUncertain: false,
      needsConfirm: false,
      stops: [{ category: "景點", title: "抵達羅瓦涅米", time: "20:15", note: null, address: null, needsConfirm: true }],
    },
  ];
  const diff = diffImportDays(existing, drafts);
  assert.equal(diff[0]?.status, "conflict");
  assert.equal(diff[0]?.stops.find((item) => item.title === "舊行程")?.fresh, false);
  assert.equal(diff[0]?.stops.find((item) => item.title === "抵達羅瓦涅米")?.fresh, true);
  assert.equal(applyGate(diff).ok, true);
  assert.equal(importSummary(diff), "修改 1 天 · 1 天要你看一下");
  const source = { stops: existing, hiddenSeeds: [] as string[], gear: ["keep"] };
  const applied = buildImportedTrip(source, existing, diff, () => "new-21");
  if ("error" in applied) throw new Error(applied.error);
  const saved = { ...source, stops: applied.stops, hiddenSeeds: applied.hiddenSeeds };
  assert.equal(saved.stops.filter((item) => item.date === "2026-12-21").map((item) => item.title).sort().join(","), "抵達羅瓦涅米,舊行程");
  assert.equal(saved.stops.some((item) => item.title === "超市"), true);
  assert.equal(saved.gear, source.gear);

  const dropped = diff.map((day) => ({ ...day, stops: day.stops.filter((item) => item.fresh) }));
  const replaced = buildImportedTrip(source, existing, dropped, () => "new-21");
  if ("error" in replaced) throw new Error(replaced.error);
  assert.equal(replaced.stops.some((item) => item.title === "舊行程"), false);
  assert.equal(replaced.stops.some((item) => item.title === "抵達羅瓦涅米"), true);
  assert.equal(replaced.stops.some((item) => item.title === "超市"), true);

  const skipped = diff.map((day) => ({ ...day, included: false }));
  const untouched = buildImportedTrip(source, existing, skipped, () => "unused");
  if ("error" in untouched) throw new Error(untouched.error);
  assert.equal(untouched.wrote, 0);
  assert.equal(untouched.stops.some((item) => item.title === "舊行程"), true);
  assert.equal(importBlockReason(existing, diff), applyGate(diff).reason);
});

test("replacing the seeded Hekla stay leaves gear alone", () => {
  const doc = { stops: [] as Stop[], hiddenSeeds: [] as string[], gear: [{ id: "gear-1" }], version: 4 };
  const visible = visibleStops(doc);
  const drafts: ImportDayDraft[] = [
    {
      date: "2027-01-02",
      city: null,
      dateUncertain: false,
      needsConfirm: false,
      stops: [{ category: "住宿", title: "冰屋 ÖÖD Hekla Horizon", time: null, note: null, address: null, needsConfirm: false }],
    },
  ];
  const diff = diffImportDays(visible, drafts);
  assert.equal(diff[0]?.status, "conflict");
  assert.equal(diff[0]?.stops.filter((item) => item.category === "住宿").length, 2);
  assert.equal(diff[0]?.stops.filter((item) => item.fresh).length, 1);
  const replaced = buildImportedTrip(doc, visible, diff, () => "stay-new");
  if ("error" in replaced) throw new Error(replaced.error);
  assert.equal(replaced.hiddenSeeds.includes("stay-hekla-2027-01-02"), true);
  assert.equal(replaced.stops.some((item) => item.title === "冰屋 ÖÖD Hekla Horizon"), true);
  assert.equal(replaced.stops.some((item) => item.title.includes("赫克拉")), true);
  const saved = { ...doc, stops: replaced.stops, hiddenSeeds: replaced.hiddenSeeds };
  assert.equal(saved.gear, doc.gear);
  assert.equal(saved.version, 4);
  assert.equal(saved.stops.some((item) => item.title === "冰屋 ÖÖD Hekla Horizon"), true);
});

test("the model never marks a time as unset, and apply waits for a chosen time", () => {
  const mapped = modelDaysToDrafts({
    days: [{
      date: "2026-12-23",
      city: null,
      stayName: null,
      stayAddress: null,
      stayTime: null,
      activities: [{ title: "附近晃", time: null, note: null }],
      transport: [],
    }],
  }, uniqueTripDates());
  assert.equal(mapped[0]?.stops[0]?.time, null);
  assert.notEqual(mapped[0]?.stops[0]?.time, UNSET_TIME);
  const day = {
    date: "2026-12-23",
    city: null,
    dateUncertain: false,
    needsConfirm: false,
    before: [],
    status: "add" as const,
    included: true,
    choice: null,
    stops: [{ category: "景點", title: "附近晃", time: null, note: null, address: null, needsConfirm: false }],
  };
  assert.equal(isChosenTime(null), false);
  assert.equal(isChosenTime(UNSET_TIME), true);
  assert.match(applyGate([day]).reason ?? "", /3|沒選時間/);
  assert.equal(applyGate([day]).reason, "還有 1 筆沒選時間");
  assert.equal(applyGate([{ ...day, included: false }]).reason, "勾選要寫入的日子");
  const chosen = { ...day, stops: [{ ...day.stops[0], time: UNSET_TIME }] };
  assert.equal(applyGate([chosen]).ok, true);
});

test("day 23 does not keep invented clocks, and lodging never blocks on time", () => {
  const dates = uniqueTripDates();
  const mapped = modelDaysToDrafts({
    days: [{
      date: "2026-12-23",
      city: "羅瓦涅米",
      stayName: "2 bedroom apartment near by Santa Claus village",
      stayAddress: "Virvatie 1, 96910 Rovaniemi, 芬蘭",
      stayTime: "20:00",
      activities: [{ title: "雪上摩托車", time: "02:30", note: null }],
      transport: [],
    }],
  }, dates);
  const [day] = stripInventedTimes(FIXTURE, mapped, dates);
  const snow = day?.stops.find((item) => item.title === "雪上摩托車");
  const stay = day?.stops.find((item) => item.category === "住宿");
  assert.equal(snow?.time, null);
  assert.equal(stay?.time, null);
  assert.equal(day?.stops.at(-1)?.category, "住宿");
  assert.ok((day?.stops.findIndex((item) => item.title === "雪上摩托車") ?? 99) < (day?.stops.findIndex((item) => item.category === "住宿") ?? 0));
  const view = {
    date: "2026-12-23",
    city: "羅瓦涅米",
    dateUncertain: false,
    needsConfirm: false,
    before: [],
    status: "add" as const,
    included: true,
    choice: null,
    stops: day?.stops ?? [],
  };
  assert.equal(applyGate([view]).reason, "還有 1 筆沒選時間");
  const stayOnly = { ...view, stops: view.stops.filter((item) => item.category === "住宿") };
  assert.equal(applyGate([stayOnly]).ok, true);
  const spoken = modelDaysToDrafts({
    days: [{
      date: "21",
      city: "羅瓦涅米",
      stayName: "Santa Claus village 公寓",
      stayAddress: null,
      stayTime: "20:00",
      activities: [],
      transport: [{ title: "抵達羅瓦涅米", time: "20:15", note: null }],
    }],
  }, dates);
  const kept = stripInventedTimes(FIXTURE, spoken, dates)[0];
  assert.equal(kept?.stops.find((item) => item.category === "交通")?.time, "20:15");
  assert.equal(kept?.stops.find((item) => item.category === "住宿")?.time, null);
  assert.equal(kept?.stops.at(-1)?.category, "住宿");
  assert.match(itineraryPrompt(FIXTURE, dates), /不要猜/);
  assert.equal(itineraryPrompt(FIXTURE, dates).includes("全部用新的"), false);
  assert.equal(itineraryPrompt(FIXTURE, dates).includes("全部保留"), false);
});

test("a day sorts unset items first, clocks ascending, and lodging last", () => {
  const ordered = orderDayStops([
    { category: "住宿", title: "公寓", time: "20:00" },
    { category: "景點", title: "雪上摩托車", time: "02:30" },
    { category: "景點", title: "附近晃", time: UNSET_TIME },
    { category: "交通", title: "火車", time: "17:52" },
    { category: "景點", title: "還沒選", time: null },
  ]);
  assert.deepEqual(ordered.map((item) => item.title), ["附近晃", "還沒選", "雪上摩托車", "火車", "公寓"]);
});

test("the same clock is a conflict, and 未定 or lodging never is", () => {
  const stops = [
    { category: "景點", title: "舊行程", time: "09:30", note: null, address: null, needsConfirm: false },
    { category: "景點", title: "雪上摩托車", time: "09:30", note: null, address: null, needsConfirm: false, fresh: true },
    { category: "景點", title: "附近晃", time: UNSET_TIME, note: null, address: null, needsConfirm: false, fresh: true },
    { category: "景點", title: "再晃", time: UNSET_TIME, note: null, address: null, needsConfirm: false },
    { category: "住宿", title: "公寓", time: "09:30", note: null, address: null, needsConfirm: false, fresh: true },
  ];
  assert.equal(duplicateItemCount(stops), 2);
  const day = {
    date: "2026-12-23",
    city: null,
    dateUncertain: false,
    needsConfirm: false,
    before: [stops[0]],
    status: "conflict" as const,
    included: true,
    choice: null,
    stops,
  };
  assert.equal(applyGate([day]).reason, "還有 2 筆時間重複");
  const resolved = { ...day, stops: stops.filter((item) => item.title !== "雪上摩托車") };
  assert.equal(applyGate([resolved]).ok, true);
  const removed = buildImportedTrip(
    { stops: [stop({ id: "old", date: "2026-12-23", title: "舊行程", time: "09:30" })], hiddenSeeds: [] },
    [stop({ id: "old", date: "2026-12-23", title: "舊行程", time: "09:30" })],
    [resolved],
    () => "kept",
  );
  if ("error" in removed) throw new Error(removed.error);
  assert.equal(removed.stops.some((item) => item.title === "雪上摩托車"), false);
  assert.equal(removed.stops.some((item) => item.title === "舊行程"), true);
  assert.equal(hasTimeClash(
    [{ id: "a", date: "2026-12-23", category: "景點", time: "09:30" }],
    { date: "2026-12-23", category: "景點", time: "09:30" },
  ), true);
  assert.equal(hasTimeClash(
    [{ id: "a", date: "2026-12-23", category: "景點", time: "09:30" }],
    { id: "a", date: "2026-12-23", category: "景點", time: "09:30" },
  ), false);
  assert.equal(hasTimeClash(
    [{ id: "a", date: "2026-12-23", category: "景點", time: UNSET_TIME }],
    { date: "2026-12-23", category: "景點", time: UNSET_TIME },
  ), false);
  assert.equal(hasTimeClash(
    [{ id: "a", date: "2026-12-23", category: "住宿", time: "09:30" }],
    { date: "2026-12-23", category: "住宿", time: "09:30" },
  ), false);
  assert.equal(DUPLICATE_TIME_MESSAGE, "這個時間已經有別的行程");
});

test("rate limit is per window and imported text does not move the city skeleton", () => {
  let hits: number[] = [];
  const start = 1_700_000_000_000;
  for (let index = 0; index < 6; index += 1) {
    const step = nextImportHits(hits, start);
    assert.equal(step.ok, true);
    hits = step.hits;
  }
  assert.equal(nextImportHits(hits, start).ok, false);
  assert.equal(nextImportHits(hits, start + 60 * 60 * 1000).ok, true);
  assert.equal(placeOnDate("2026-12-21", [{ date: "2026-12-21", text: "Santa Claus village Virvatie Rovaniemi" }]).id, "rovaniemi");
  assert.equal(placeOnDate("2026-12-28").id, "reykjavik");
  assert.equal(placeOnDate("2026-12-29").id, "thingvellir");
  assert.equal(placeOnDate("2026-12-26", [{ date: "2026-12-26", text: "G19 Boutique Apartments Akureyri" }]).id, "reykjavik");
});
