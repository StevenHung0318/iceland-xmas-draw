import { placeById, placeOnDate, type DayPlace } from "./trip-phase";
import { emptyForecast, forecastForDate, forecastFromMeteo, nightCloudFor, type MeteoSlice, type PlaceForecast } from "./weather";

export type RoadLevel = "green" | "amber" | "red";

export type RoadReading = {
  tempC: number | null;
  gust: number | null;
  snowfall: number | null;
  precip: number | null;
  visibility: number | null;
};

export type RoadCard = {
  name: string;
  level: RoadLevel;
  title: string;
  detail: string;
  tempC: number | null;
  gust: number | null;
};

export type CloudCard = {
  name: string;
  percent: number | null;
  word: string;
};

export type PlaceLive = {
  id: string;
  name: string;
  percent: number | null;
  advice: string;
  sky: string;
  cloud: number | null;
};

export type LiveReport = {
  stale: boolean;
  offline: boolean;
  updatedAt: string;
  /** Kp used for tonight's chance. Shown only in the aurora detail. */
  kp: number | null;
  places: PlaceLive[];
  forecasts: PlaceForecast[];
  roads: Array<RoadCard & { id: string }>;
};

export const CORRIDORS = [
  { id: "reykjavik", name: "雷克雅維克市區", latitude: 64.1466, longitude: -21.9426, aurora: true },
  { id: "thingvellir", name: "黃金圈 (Þingvellir)", latitude: 64.2559, longitude: -21.129, aurora: false },
  { id: "vik", name: "南岸 1 號公路 (Vík)", latitude: 63.4186, longitude: -19.006, aurora: true },
  { id: "jokulsarlon", name: "冰河湖 (Jökulsárlón)", latitude: 64.0784, longitude: -16.2306, aurora: false },
  { id: "rovaniemi", name: "羅瓦涅米 (Rovaniemi)", latitude: 66.5039, longitude: 25.7294, aurora: true },
] as const;

const NIGHT_HOURS = new Set([21, 22, 23, 0, 1, 2, 3]);
/** Weather, aurora, and road readings are reused for one hour. */
export const LIVE_TTL_MS = 60 * 60 * 1000;
const TTL_MS = LIVE_TTL_MS;

let cache: { at: number; data: LiveReport } | null = null;

export function kpVerdict(value: number): string {
  if (value < 2) return "平靜";
  if (value < 3) return "微弱極光活動";
  if (value < 4) return "中等極光活動";
  if (value < 5) return "明顯極光活動";
  if (value < 7) return "強烈極光活動";
  return "極光大爆發";
}

export function cloudWord(percent: number): string {
  if (percent < 30) return "晴朗";
  if (percent < 60) return "部分雲";
  if (percent < 80) return "多雲";
  return "厚雲";
}

export type AuroraView = {
  percent: number | null;
  advice: string;
  sky: string;
};

export function skyLine(cloud: number): string {
  const rounded = Math.round(cloud);
  if (cloud < 40) return `天空晴朗（雲量 ${rounded}%）`;
  if (cloud < 85) return `天空有些雲（雲量 ${rounded}%）`;
  return `雲層很厚（雲量 ${rounded}%）`;
}

/** Technical note for the aurora info button. The card itself stays a single percentage. */
export function auroraDetail(kp: number | null, cloud: number | null): { kp: string; cloud: string; note: string } {
  return {
    kp: kp === null ? "NOAA Kp 尚無" : `NOAA Kp ${kp.toFixed(1)}`,
    cloud: cloud === null ? "雲量尚無" : `雲量 ${Math.round(cloud)}%`,
    note: "看到機率只用這一晚的雲量，配上 NOAA 對同一晚的 Kp。指數大約只預報 3 天。",
  };
}

/** Plain viewing chance. The card shows the percent; the sentence stays off the card. */
export function viewingChance(kp: number | null, cloud: number | null): AuroraView {
  if (cloud === null) return { percent: null, advice: "今晚雲量暫時沒有", sky: "雲量尚無" };
  const sky = skyLine(cloud);
  const solar = kp === null ? 2 : Math.max(0, kp);
  if (cloud >= 85) {
    const percent = solar >= 4 ? 15 : solar >= 2 ? 10 : 5;
    return { percent, advice: "雲層太厚，今晚先安心睡", sky };
  }
  if (cloud >= 40) {
    const span = (cloud - 40) / 44;
    const percent = Math.min(50, Math.max(15, Math.round(50 - span * 35)));
    return { percent, advice: "雲層偶爾會散開，半夜可碰碰運氣", sky };
  }
  let percent = 45;
  if (solar >= 5) percent = 90;
  else if (solar >= 4) percent = 80;
  else if (solar >= 3) percent = 72;
  else if (solar >= 2) percent = 58;
  const advice = solar < 2 ? "天氣很晴朗，但今晚太陽活動偏弱" : "今晚很有機會，穿暖出門追光！";
  return { percent: Math.min(95, percent), advice, sky };
}

export function chaseLine(kp: number | null, cloud: number | null, place: string | null): string {
  if (kp === null && cloud === null) return "今晚追光資料暫時沒有，稍後再看";
  const cloudText = cloud === null ? "雲量尚無" : `今晚雲量 ${Math.round(cloud)}%（${cloudWord(cloud)}）`;
  const where = place ? `${place} ` : "";
  if (cloud !== null && cloud >= 80) return `${where}${cloudText} → 建議先泡溫泉休息`;
  if (kp === null) return `${where}${cloudText}`;
  const kpText = `Kp ${kp.toFixed(1)}`;
  if ((cloud === null || cloud < 40) && kp >= 3) return `${where}${cloudText}＋ ${kpText} → 追光機會高`;
  if (cloud !== null && cloud >= 70) return `${where}${cloudText} → 建議先泡溫泉休息`;
  if (kp >= 3) return `${where}${cloudText}＋ ${kpText} → 有機會，可以出門等`;
  return `${where}${cloudText}＋ ${kpText} → 機會普通`;
}

/** Green / amber / red driving summary for a Taiwanese driver. Red wins over amber. */
export function roadVerdict(input: RoadReading): { level: RoadLevel; title: string; detail: string } {
  const gust = input.gust ?? 0;
  const snow = input.snowfall ?? 0;
  const lowVis = input.visibility !== null && input.visibility < 1000;
  if (gust >= 20 || snow >= 1 || lowVis) {
    return { level: "red", title: "天氣惡劣／能見度低", detail: "建議暫緩上路" };
  }
  const wind = gust >= 12;
  const ice = input.tempC !== null && input.tempC <= 0 && ((input.precip ?? 0) > 0 || snow > 0);
  if (wind && ice) return { level: "amber", title: "注意強風／路面結冰", detail: "強陣風注意開車門，路面可能結冰請放慢車速" };
  if (wind) return { level: "amber", title: "注意強風／路面結冰", detail: "強陣風注意開車門" };
  if (ice) return { level: "amber", title: "注意強風／路面結冰", detail: "路面可能結冰請放慢車速" };
  return { level: "green", title: "路況順暢", detail: "風勢不大，沒有明顯降雪" };
}

function kpRow(row: unknown): { time: string | null; value: number | null } {
  if (Array.isArray(row)) {
    const value = Number(row[1]);
    return { time: typeof row[0] === "string" ? row[0] : null, value: Number.isFinite(value) ? value : null };
  }
  if (row && typeof row === "object") {
    const record = row as { time_tag?: unknown; Kp?: unknown; kp?: unknown };
    const value = Number(record.Kp ?? record.kp);
    return { time: typeof record.time_tag === "string" ? record.time_tag : null, value: Number.isFinite(value) ? value : null };
  }
  return { time: null, value: null };
}

export function latestKp(payload: unknown): number | null {
  if (!Array.isArray(payload)) return null;
  for (let index = payload.length - 1; index >= 0; index -= 1) {
    const { value } = kpRow(payload[index]);
    if (value !== null) return Math.round(value * 10) / 10;
  }
  return null;
}

/**
 * Peak Kp whose timestamp falls inside `[startMs, endMs]`.
 * Returns null when the file has no row for that window, so a later night
 * is not filled in with tonight's Kp.
 */
export function kpInWindow(payload: unknown, startMs: number, endMs: number): number | null {
  if (!Array.isArray(payload)) return null;
  let peak: number | null = null;
  for (const row of payload) {
    const { time, value } = kpRow(row);
    if (value === null || !time || time === "time_tag") continue;
    const stamp = time.replace(" ", "T");
    const ms = Date.parse(stamp.endsWith("Z") ? stamp : `${stamp}Z`);
    if (!Number.isFinite(ms) || ms < startMs || ms > endMs) continue;
    peak = peak === null ? value : Math.max(peak, value);
  }
  return peak === null ? null : Math.round(peak * 10) / 10;
}

export function nightWindow(date: string, offsetSeconds: number): { start: number; end: number } {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
  return {
    start: Date.parse(`${date}T21:00:00Z`) - offsetSeconds * 1000,
    end: Date.parse(`${next}T03:00:00Z`) - offsetSeconds * 1000,
  };
}

/** Highest forecast Kp inside the next `hours` hours. Times in the file are UTC. */
export function forecastPeak(payload: unknown, nowMs: number, hours = 18): number | null {
  if (!Array.isArray(payload)) return null;
  const end = nowMs + hours * 3_600_000;
  let peak: number | null = null;
  for (const row of payload) {
    const { time, value } = kpRow(row);
    if (value === null || !time || time === "time_tag") continue;
    const stamp = time.replace(" ", "T");
    const ms = Date.parse(stamp.endsWith("Z") ? stamp : `${stamp}Z`);
    if (!Number.isFinite(ms) || ms < nowMs - 3 * 3_600_000 || ms > end) continue;
    peak = peak === null ? value : Math.max(peak, value);
  }
  return peak === null ? null : Math.round(peak * 10) / 10;
}

/** Average cloud cover of the first 21:00–03:00 block in a local hourly series. */
export function firstNightCloud(times: string[], covers: Array<number | null | undefined>): number | null {
  const groups = new Map<string, number[]>();
  for (let index = 0; index < times.length; index += 1) {
    const stamp = times[index];
    const cover = covers[index];
    if (!stamp || typeof cover !== "number" || !Number.isFinite(cover)) continue;
    const hour = Number(stamp.slice(11, 13));
    if (!NIGHT_HOURS.has(hour)) continue;
    const date = stamp.slice(0, 10);
    const key = hour >= 21 ? date : shiftDate(date, -1);
    const list = groups.get(key) ?? [];
    list.push(cover);
    groups.set(key, list);
  }
  const first = [...groups.keys()].sort()[0];
  const values = first ? groups.get(first) : undefined;
  if (!values || values.length === 0) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function shiftDate(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function fallbackLive(): LiveReport {
  const empty = viewingChance(null, null);
  return {
    stale: true,
    offline: true,
    updatedAt: new Date().toISOString(),
    kp: null,
    forecasts: CORRIDORS.map((place) => emptyForecast(place.id)),
    places: CORRIDORS.map((place) => ({
      id: place.id,
      name: place.name,
      percent: empty.percent,
      advice: empty.advice,
      sky: empty.sky,
      cloud: null,
    })),
    roads: CORRIDORS.map((place) => ({
      id: place.id,
      name: place.name,
      level: "amber",
      title: "路況暫時沒有",
      detail: "稍後再看即時天氣",
      tempC: null,
      gust: null,
    })),
  };
}

async function readJson(url: string): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`live ${response.status}`);
  return response.json();
}

type Meteo = MeteoSlice & {
  current?: MeteoSlice["current"] & {
    wind_gusts_10m?: number;
    snowfall?: number;
    visibility?: number;
  };
  hourly?: MeteoSlice["hourly"] & { cloud_cover?: Array<number | null> };
};

/** Celsius is explicit. Open-Meteo's default wind unit is km/h and would turn every road red. */
export function openMeteoParams(): URLSearchParams {
  return new URLSearchParams({
    latitude: CORRIDORS.map((place) => place.latitude).join(","),
    longitude: CORRIDORS.map((place) => place.longitude).join(","),
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,snowfall,precipitation,visibility",
    hourly: "temperature_2m,weather_code,precipitation_probability,cloud_cover",
    daily: "temperature_2m_max,temperature_2m_min,sunrise,sunset",
    timezone: "auto",
    forecast_days: "2",
    temperature_unit: "celsius",
    wind_speed_unit: "ms",
  });
}

async function loadMeteo(): Promise<Meteo[]> {
  const params = openMeteoParams();
  const data = await readJson(`https://api.open-meteo.com/v1/forecast?${params}`);
  return Array.isArray(data) ? (data as Meteo[]) : [data as Meteo];
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export type DayLive = {
  stale: boolean;
  offline: boolean;
  updatedAt: string;
  date: string;
  shownDate: string;
  limited: boolean;
  place: DayPlace;
  kp: number | null;
  cloud: number | null;
  percent: number | null;
  forecast: PlaceForecast;
  road: (RoadCard & { id: string }) | null;
};

const dayCache = new Map<string, { at: number; data: DayLive }>();

export function placeForecastParams(place: DayPlace): URLSearchParams {
  return new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,snowfall,precipitation,visibility",
    hourly: "temperature_2m,weather_code,precipitation_probability,cloud_cover",
    daily: "temperature_2m_max,temperature_2m_min,sunrise,sunset",
    timezone: "auto",
    forecast_days: "16",
    temperature_unit: "celsius",
    wind_speed_unit: "ms",
  });
}

function emptyDay(place: DayPlace, date: string, now: number): DayLive {
  return {
    stale: true,
    offline: true,
    updatedAt: new Date(now).toISOString(),
    date,
    shownDate: date,
    limited: true,
    place,
    kp: null,
    cloud: null,
    percent: null,
    forecast: emptyForecast(place.id),
    road: null,
  };
}

export async function getDayLive(date: string, placeId: string | null, now = Date.now()): Promise<DayLive> {
  const place = placeById(placeId) ?? placeOnDate(date);
  const key = `${place.id}:${date}`;
  const hit = dayCache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.data;
  try {
    const [meteoResult, kpResult, forecastResult] = await Promise.allSettled([
      readJson(`https://api.open-meteo.com/v1/forecast?${placeForecastParams(place)}`),
      readJson("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"),
      readJson("https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json"),
    ]);
    const meteo = meteoResult.status === "fulfilled" ? meteoResult.value as Meteo : undefined;
    const currentKp = kpResult.status === "fulfilled" ? latestKp(kpResult.value) : null;
    if (!meteo && currentKp === null) throw new Error("live empty");
    const dated = forecastForDate(place.id, meteo, date, now);
    const cloud = nightCloudFor(meteo?.hourly?.time ?? [], meteo?.hourly?.cloud_cover ?? [], dated.shownDate);
    const offset = typeof meteo?.utc_offset_seconds === "number" ? meteo.utc_offset_seconds : 0;
    const night = nightWindow(dated.shownDate, offset);
    const forecastKp = forecastResult.status === "fulfilled" ? kpInWindow(forecastResult.value, night.start, night.end) : null;
    const observedKp = kpResult.status === "fulfilled" ? kpInWindow(kpResult.value, night.start, night.end) : null;
    const nightKp = forecastKp === null ? observedKp : observedKp === null ? forecastKp : Math.max(forecastKp, observedKp);
    const view = place.aurora && nightKp !== null ? viewingChance(nightKp, cloud) : null;
    const current = meteo?.current;
    const reading: RoadReading = {
      tempC: num(current?.temperature_2m),
      gust: num(current?.wind_gusts_10m),
      snowfall: num(current?.snowfall),
      precip: num(current?.precipitation),
      visibility: num(current?.visibility),
    };
    const road = place.id === "taipei" || reading.tempC === null ? null : {
      id: place.id,
      name: place.name,
      ...roadVerdict(reading),
      tempC: Math.round(reading.tempC),
      gust: reading.gust === null ? null : Math.round(reading.gust),
    };
    const report: DayLive = {
      stale: false,
      offline: false,
      updatedAt: new Date(now).toISOString(),
      date,
      shownDate: dated.shownDate,
      limited: dated.limited,
      place,
      kp: nightKp,
      cloud,
      percent: view?.percent ?? null,
      forecast: dated.forecast,
      road,
    };
    dayCache.set(key, { at: now, data: report });
    return report;
  } catch {
    return hit?.data ? { ...hit.data, stale: true } : emptyDay(place, date, now);
  }
}

export async function getLiveReport(now = Date.now()): Promise<LiveReport> {
  if (cache && now - cache.at < TTL_MS) return cache.data;
  try {
    const [meteoResult, kpResult, forecastResult] = await Promise.allSettled([
      loadMeteo(),
      readJson("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"),
      readJson("https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json"),
    ]);
    const meteo = meteoResult.status === "fulfilled" ? meteoResult.value : [];
    const currentKp = kpResult.status === "fulfilled" ? latestKp(kpResult.value) : null;
    const tonightKp = forecastResult.status === "fulfilled" ? forecastPeak(forecastResult.value, now) : null;
    if (meteo.length === 0 && currentKp === null) throw new Error("live empty");
    const solar = tonightKp ?? currentKp;
    const roads = CORRIDORS.map((place, index) => {
      const current = meteo[index]?.current;
      const reading: RoadReading = {
        tempC: num(current?.temperature_2m),
        gust: num(current?.wind_gusts_10m),
        snowfall: num(current?.snowfall),
        precip: num(current?.precipitation),
        visibility: num(current?.visibility),
      };
      const verdict = roadVerdict(reading);
      return {
        id: place.id,
        name: place.name,
        ...verdict,
        tempC: reading.tempC === null ? null : Math.round(reading.tempC),
        gust: reading.gust === null ? null : Math.round(reading.gust),
      };
    });
    const places: PlaceLive[] = CORRIDORS.map((place, index) => {
      const block = meteo[index];
      const cloud = firstNightCloud(block?.hourly?.time ?? [], block?.hourly?.cloud_cover ?? []);
      const view = viewingChance(solar, cloud);
      return { id: place.id, name: place.name, cloud, percent: view.percent, advice: view.advice, sky: view.sky };
    });
    const forecasts = CORRIDORS.map((place, index) => forecastFromMeteo(place.id, meteo[index], now));
    const report: LiveReport = {
      stale: false,
      offline: false,
      updatedAt: new Date(now).toISOString(),
      kp: solar,
      places,
      forecasts,
      roads,
    };
    cache = { at: now, data: report };
    return report;
  } catch {
    if (cache) return { ...cache.data, stale: true };
    return fallbackLive();
  }
}
