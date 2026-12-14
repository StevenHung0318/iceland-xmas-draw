import type { Stop } from "./hub-types";
import { mergeSeededStays, parseStopCategory, SEEDED_STAYS, uniqueTripDates } from "./trip-data";

/** One place to change the models. The browser never receives these ids. */
export const ITINERARY_MODELS = {
  primary: "google/gemini-2.5-flash-lite",
  retry: "google/gemini-2.5-flash",
} as const;

export const IMPORT_MAX_CHARS = 8000;
export const IMPORT_RATE_LIMIT = 6;
export const IMPORT_RATE_WINDOW_MS = 60 * 60 * 1000;
export const IMPORT_UNDO_KEY = "santa:trip:itinerary-undo";
export const IMPORT_RATE_KEY = "santa:trip:import-rate";

/** A person chose “no clock time”. The model is not allowed to write this itself. */
export const UNSET_TIME = "未定";

export function isChosenTime(time: string | null | undefined): boolean {
  if (!time) return false;
  if (time === UNSET_TIME) return true;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

export function displayTime(time: string | null | undefined): string {
  if (!time || time === UNSET_TIME) return "時間未定";
  return time;
}

/** Lodging is the night's stay. A clock is optional and never blocks apply. */
export function needsChosenTime(stop: { category: string; title?: string; time: string | null | undefined }): boolean {
  if (stop.category === "住宿") return false;
  if (stop.title != null && !stop.title.trim()) return false;
  return !isChosenTime(stop.time);
}

function stopGroup(stop: { category: string; time: string | null | undefined }): number {
  if (stop.category === "住宿") return 2;
  if (!isChosenTime(stop.time) || stop.time === UNSET_TIME) return 0;
  return 1;
}

function stopClock(stop: { category: string; time: string | null | undefined }): string {
  if (stopGroup(stop) === 1) return stop.time ?? "";
  if (stop.category === "住宿" && stop.time && stop.time !== UNSET_TIME && isChosenTime(stop.time)) return stop.time;
  return stop.category === "住宿" ? "99:99" : "";
}

/** 未定 and missing times first, then clocks, lodging always last. */
export function compareDayStops(
  a: { category: string; time: string | null | undefined },
  b: { category: string; time: string | null | undefined },
): number {
  return stopGroup(a) - stopGroup(b) || stopClock(a).localeCompare(stopClock(b));
}

export function orderDayStops<T extends { category: string; time: string | null }>(stops: readonly T[]): T[] {
  return stops
    .map((stop, index) => ({ stop, index }))
    .sort((a, b) => compareDayStops(a.stop, b.stop) || a.index - b.index)
    .map((row) => row.stop);
}

export const QUOTA_MESSAGE = "AI 額度暫時用完，請稍後再試，或先手動編輯行程";
export const RETRY_MESSAGE = "沒讀成，再按一次就好。你貼的文字還在。";

export type ImportStopDraft = {
  category: string;
  title: string;
  time: string | null;
  note: string | null;
  address: string | null;
  needsConfirm: boolean;
  /** True when this row came from the pasted text. Saved rows omit it. */
  fresh?: boolean;
};

/** Exact clock that can collide. 未定 and lodging never do. */
export function clockKey(stop: { category: string; time: string | null | undefined }): string | null {
  if (stop.category === "住宿") return null;
  if (!stop.time || stop.time === UNSET_TIME) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(stop.time)) return null;
  return stop.time;
}

export function duplicateTimeKeys(stops: readonly { category: string; time: string | null | undefined }[]): Set<string> {
  const counts = new Map<string, number>();
  for (const stop of stops) {
    const key = clockKey(stop);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, count]) => count > 1).map(([key]) => key));
}

export function duplicateItemCount(stops: readonly { category: string; time: string | null | undefined }[]): number {
  const keys = duplicateTimeKeys(stops);
  if (!keys.size) return 0;
  return stops.filter((stop) => {
    const key = clockKey(stop);
    return key != null && keys.has(key);
  }).length;
}

export const DUPLICATE_TIME_MESSAGE = "這個時間已經有別的行程";

export function hasTimeClash(
  stops: readonly { id?: string; date: string; category: string; time: string | null }[],
  next: { id?: string; date: string; category: string; time: string | null },
): boolean {
  const key = clockKey(next);
  if (!key) return false;
  return stops.some((stop) => stop.date === next.date && stop.id !== next.id && clockKey(stop) === key);
}

export type ImportDayDraft = {
  date: string;
  city: string | null;
  dateUncertain: boolean;
  needsConfirm: boolean;
  stops: ImportStopDraft[];
};

export type ImportDayView = ImportDayDraft & {
  status: "add" | "same" | "conflict";
  included: boolean;
  choice: "replace" | "keep" | null;
  before: ImportStopDraft[];
};

export type ItinerarySnapshot = {
  stops: Stop[];
  hiddenSeeds: string[];
};

export type ItineraryUndoDoc = ItinerarySnapshot & {
  version: number;
  active: boolean;
};

export type ImportRateDoc = {
  version: number;
  hits: Record<string, number[]>;
};

type StopLike = {
  id?: string;
  date: string;
  title: string;
  time: string | null;
  note: string | null;
  category: string;
  address?: string | null;
};

const LABELED_SECRET =
  /(?:訂位編號|訂位號碼|訂單編號|訂單號|訂單|確認碼|確認號|預訂編號|電話|booking(?:\s*(?:ref|code|id))?|pnr|pin|密碼|驗證碼)\s*[:：#]?\s*[A-Za-z0-9+-]{3,}/gi;
const PHONE = /(?:\+\d{1,3}[\s-]?)?(?:\d[\s-]?){8,14}\d/g;

export function stripItineraryPII(text: string): string {
  return text.replace(LABELED_SECRET, " ").replace(PHONE, " ").replace(/\s+/g, " ").trim();
}

export function resolveTripDate(raw: string, dates: readonly string[]): { date: string; uncertain: boolean } | null {
  const text = raw.trim();
  if (!text) return null;
  if (dates.includes(text)) return { date: text, uncertain: false };
  const iso = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (iso) {
    const date = `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
    return dates.includes(date) ? { date, uncertain: false } : null;
  }
  const monthDay = text.match(/^(\d{1,2})\s*[\/月.]\s*(\d{1,2})/);
  if (monthDay) {
    const month = Number(monthDay[1]);
    const day = Number(monthDay[2]);
    const found = dates.find((date) => Number(date.slice(5, 7)) === month && Number(date.slice(8)) === day);
    return found ? { date: found, uncertain: false } : null;
  }
  if (/^\d{1,2}$/.test(text)) {
    const day = Number(text);
    const found = dates.filter((date) => Number(date.slice(8)) === day);
    if (found.length === 1) return { date: found[0], uncertain: true };
  }
  return null;
}

export function readClock(raw: string | null | undefined): { time: string | null; uncertain: boolean } {
  if (raw == null) return { time: null, uncertain: false };
  const text = raw.trim();
  if (!text) return { time: null, uncertain: false };
  const exact = text.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (exact) return { time: text, uncertain: false };
  const spoken = text.match(/(凌晨|早上|上午|中午|下午|晚上|傍晚)?\s*(\d{1,2})\s*[:：.點時]\s*(\d{1,2})?/);
  if (!spoken) return { time: null, uncertain: true };
  let hour = Number(spoken[2]);
  const minute = spoken[3] ? Number(spoken[3]) : 0;
  const label = spoken[1] ?? "";
  if (hour > 23 || minute > 59) return { time: null, uncertain: true };
  if ((label === "下午" || label === "晚上" || label === "傍晚") && hour < 12) hour += 12;
  if (label === "中午" && hour < 11) hour += 12;
  if ((label === "凌晨" || label === "上午") && hour === 12) hour = 0;
  const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return { time, uncertain: true };
}

function tidy(value: string | null | undefined, max: number): { text: string; trimmed: boolean } {
  const clean = stripItineraryPII(value ?? "");
  if (!clean) return { text: "", trimmed: false };
  if (clean.length <= max) return { text: clean, trimmed: false };
  return { text: clean.slice(0, max).trim(), trimmed: true };
}

function asDraft(stop: StopLike): ImportStopDraft {
  return {
    category: stop.category,
    title: stop.title,
    time: stop.time,
    note: stop.note,
    address: stop.address ?? null,
    needsConfirm: false,
  };
}

function fingerprint(stops: ImportStopDraft[]): string {
  return stops
    .map((stop) =>
      [stop.category, stop.title.trim(), stop.time ?? "", (stop.note ?? "").trim(), (stop.address ?? "").trim()].join("|"),
    )
    .sort()
    .join("\n");
}

export function restatus(day: ImportDayView): ImportDayView {
  const status = day.before.length === 0 ? "add" : fingerprint(day.before) === fingerprint(day.stops) ? "same" : "conflict";
  const needsConfirm = day.dateUncertain || day.stops.some((stop) => stop.needsConfirm);
  return {
    ...day,
    status,
    needsConfirm,
    included: status === "same" ? false : day.included,
    choice: null,
  };
}

function rank(day: ImportDayView): number {
  if (day.status === "conflict") return 0;
  if (day.needsConfirm) return 1;
  if (day.status === "add") return 2;
  return 3;
}

export function orderImportDays(days: ImportDayView[]): ImportDayView[] {
  return [...days].sort((a, b) => rank(a) - rank(b) || a.date.localeCompare(b.date));
}

export function mergeReviewStops(saved: readonly ImportStopDraft[], incoming: readonly ImportStopDraft[]): ImportStopDraft[] {
  return orderDayStops([
    ...saved.map((stop) => ({ ...stop, fresh: false })),
    ...incoming.map((stop) => ({ ...stop, fresh: true })),
  ]);
}

export function diffImportDays(existing: readonly StopLike[], drafts: readonly ImportDayDraft[]): ImportDayView[] {
  return orderImportDays(
    drafts.map((draft) => {
      const before = existing.filter((stop) => stop.date === draft.date).map(asDraft);
      return restatus({
        ...draft,
        before,
        stops: mergeReviewStops(before, draft.stops),
        status: "add",
        included: true,
        choice: null,
      });
    }),
  );
}

export function importSummary(days: readonly ImportDayView[]): string {
  const added = days.filter((day) => day.status === "add").length;
  const changed = days.filter((day) => day.status === "conflict").length;
  const confirm = days.filter((day) => day.needsConfirm).length;
  const parts: string[] = [];
  if (added) parts.push(`新增 ${added} 天`);
  if (changed) parts.push(`修改 ${changed} 天`);
  if (confirm) parts.push(`${confirm} 天要你看一下`);
  return parts.length ? parts.join(" · ") : "沒有要改的日子";
}

export function willWrite(day: ImportDayView): boolean {
  if (!day.included || day.status === "same") return false;
  if (day.status === "add") return day.stops.some((stop) => stop.title.trim());
  return true;
}

export function missingTimeCount(days: readonly ImportDayView[]): number {
  return days.reduce((total, day) => {
    if (!willWrite(day)) return total;
    return total + day.stops.filter((stop) => needsChosenTime(stop)).length;
  }, 0);
}

export function duplicateTimeCount(days: readonly ImportDayView[]): number {
  return days.reduce((total, day) => (willWrite(day) ? total + duplicateItemCount(day.stops) : total), 0);
}

export function applyGate(days: readonly ImportDayView[]): { ok: boolean; count: number; reason: string | null } {
  const count = days.filter(willWrite).length;
  const parts: string[] = [];
  const duplicates = duplicateTimeCount(days);
  const missing = missingTimeCount(days);
  if (duplicates) parts.push(`還有 ${duplicates} 筆時間重複`);
  if (missing) parts.push(`還有 ${missing} 筆沒選時間`);
  if (parts.length) return { ok: false, count, reason: parts.join(" · ") };
  if (!count) return { ok: false, count: 0, reason: "勾選要寫入的日子" };
  return { ok: true, count, reason: null };
}

export function importBlockReason(existing: readonly StopLike[], days: readonly ImportDayView[]): string | null {
  const aligned = days.map((day) => {
    const before = existing.filter((stop) => stop.date === day.date).map(asDraft);
    return restatus({ ...day, before });
  });
  return applyGate(aligned).reason;
}

type ModelItem = { title?: string | null; time?: string | null; note?: string | null; uncertain?: boolean | null };
type ModelDay = {
  date?: string | null;
  city?: string | null;
  stayName?: string | null;
  stayAddress?: string | null;
  stayTime?: string | null;
  uncertain?: boolean | null;
  activities?: ModelItem[] | null;
  transport?: ModelItem[] | null;
};

function activityCategory(title: string): string {
  if (/溫泉|温泉/.test(title)) return "溫泉";
  if (/吃|餐|午餐|晚餐|早餐|咖啡|餐廳/.test(title)) return "吃飯";
  return "景點";
}

function pushItem(
  bucket: ImportStopDraft[],
  category: string,
  item: { title: string; time: string | null; note: string | null; address: string | null; uncertain: boolean },
) {
  const title = tidy(item.title.replaceAll("温泉", "溫泉"), 60);
  if (!title.text) return;
  const note = tidy(item.note, 80);
  const address = tidy(item.address, 80);
  const clock = readClock(item.time === UNSET_TIME ? null : item.time);
  const parsed = parseStopCategory(category) ?? "景點";
  bucket.push({
    category: parsed,
    title: title.text,
    time: clock.time,
    note: note.text || null,
    address: address.text || null,
    needsConfirm: item.uncertain || clock.uncertain || title.trimmed || note.trimmed || address.trimmed,
    fresh: false,
  });
}

export function modelDaysToDrafts(raw: { days?: ModelDay[] | null }, dates: readonly string[]): ImportDayDraft[] {
  const byDate = new Map<string, ImportDayDraft>();
  for (const day of raw.days ?? []) {
    const resolved = resolveTripDate(String(day.date ?? ""), dates);
    if (!resolved) continue;
    const stops: ImportStopDraft[] = [];
    if (day.stayName) {
      pushItem(stops, "住宿", {
        title: day.stayName,
        time: day.stayTime ?? null,
        note: null,
        address: day.stayAddress ?? null,
        uncertain: false,
      });
    }
    for (const item of day.activities ?? []) {
      const title = item.title ?? "";
      pushItem(stops, activityCategory(title), {
        title,
        time: item.time ?? null,
        note: item.note ?? null,
        address: null,
        uncertain: item.uncertain === true,
      });
    }
    for (const item of day.transport ?? []) {
      pushItem(stops, "交通", {
        title: item.title ?? "",
        time: item.time ?? null,
        note: item.note ?? null,
        address: null,
        uncertain: item.uncertain === true,
      });
    }
    if (!stops.length) continue;
    const city = tidy(day.city, 40);
    const dateUncertain = resolved.uncertain || day.uncertain === true;
    const existing = byDate.get(resolved.date);
    const next: ImportDayDraft = {
      date: resolved.date,
      city: city.text || existing?.city || null,
      dateUncertain: dateUncertain || existing?.dateUncertain || false,
      needsConfirm: false,
      stops: [...(existing?.stops ?? []), ...stops].slice(0, 12),
    };
    next.stops = orderDayStops(next.stops);
    next.needsConfirm = next.dateUncertain || next.stops.some((stop) => stop.needsConfirm);
    byDate.set(resolved.date, next);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

const CLOCK_IN_TEXT =
  /(?:凌晨|早上|上午|中午|下午|晚上|傍晚)\s*\d{1,2}\s*[:：.點時]\s*\d{1,2}|(?:[01]\d|2[0-3]):[0-5]\d|\d{1,2}\s*[:：.]\s*\d{1,2}/g;

export function clocksInText(text: string): Set<string> {
  const found = new Set<string>();
  for (const match of text.matchAll(CLOCK_IN_TEXT)) {
    const clock = readClock(match[0].replace(/\s+/g, ""));
    if (clock.time) found.add(clock.time);
  }
  return found;
}

function sourceWindows(text: string, dates: readonly string[]): Map<string, string> | null {
  const lines = text.split(/\n/);
  const marks: { date: string; index: number }[] = [];
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    const monthDay = trimmed.match(/^(\d{1,2})\s*[\/月.]\s*(\d{1,2})(?!\d)/);
    const bare = trimmed.match(/^(\d{1,2})(?!\d)/);
    const raw = monthDay ? `${monthDay[1]}/${monthDay[2]}` : bare ? bare[1] : "";
    if (!raw) return;
    const resolved = resolveTripDate(raw, dates);
    if (!resolved) return;
    marks.push({ date: resolved.date, index });
  });
  if (!marks.length) return null;
  const windows = new Map<string, string>();
  marks.forEach((mark, index) => {
    const end = marks[index + 1]?.index ?? lines.length;
    const slice = lines.slice(mark.index, end).join("\n");
    windows.set(mark.date, `${windows.get(mark.date) ?? ""}\n${slice}`);
  });
  return windows;
}

/** Drop clocks the source never wrote. The model must not invent 20:00 or 02:30. */
export function stripInventedTimes(source: string, drafts: readonly ImportDayDraft[], dates: readonly string[]): ImportDayDraft[] {
  const windows = sourceWindows(source, dates);
  return drafts.map((day) => {
    const slice = windows ? windows.get(day.date) ?? "" : source;
    const allowed = clocksInText(slice);
    const stops = orderDayStops(
      day.stops.map((stop) => {
        if (!stop.time || stop.time === UNSET_TIME) return { ...stop, time: null };
        if (allowed.has(stop.time)) return stop;
        return { ...stop, time: null };
      }),
    );
    return {
      ...day,
      stops,
      needsConfirm: day.dateUncertain || stops.some((stop) => stop.needsConfirm),
    };
  });
}

function errorBlob(error: unknown): { status: unknown; blob: string } {
  if (!error || typeof error !== "object") return { status: undefined, blob: "" };
  const record = error as { statusCode?: unknown; status?: unknown; message?: unknown; responseBody?: unknown; data?: unknown };
  const data = typeof record.data === "string" ? record.data : JSON.stringify(record.data ?? "");
  return {
    status: record.statusCode ?? record.status,
    blob: `${String(record.message ?? "")} ${String(record.responseBody ?? "")} ${data}`,
  };
}

/** A free-tier team was asked for a model that needs purchased credits. */
export function isModelDenied(error: unknown): boolean {
  const { status, blob } = errorBlob(error);
  return status === 403 && /free tier|not available|not allowed|model/i.test(blob);
}

export function isQuotaError(error: unknown): boolean {
  if (isModelDenied(error)) return false;
  const { status, blob } = errorBlob(error);
  return status === 402 || /quota|credit|insufficient|billing|payment required|額度/i.test(blob);
}

export function mapItineraryFailure(error: unknown): string {
  return isQuotaError(error) ? QUOTA_MESSAGE : RETRY_MESSAGE;
}

export type ItineraryModel = (model: string, prompt: string) => Promise<unknown>;

export function imageMissNote(index: number): string {
  return `第 ${index} 張圖片沒有辨識到行程`;
}

export function itineraryPrompt(
  text: string,
  dates: readonly string[],
  hasImages = false,
  image?: { index: number; count: number },
): string {
  return [
    hasImages
      ? "把使用者貼上的文字和附上的照片整理成結構化資料。只根據看得到的文字或照片，不要發明沒寫到、沒拍到的活動、餐廳或住宿。"
      : "把使用者貼上的行程整理成結構化資料。只根據原文，不要發明沒寫到的活動、餐廳或住宿。",
    image
      ? `這是第 ${image.index} 張照片，一共 ${image.count} 張。每一張都要讀。請只輸出這一張照片上的行程，不要略過，也不要把別張照片的內容混進來。`
      : "",
    "空白的日子不要輸出。像「再看看」「怎麼安排」這種還沒決定的句子，不要寫成行程。",
    "不要輸出訂位編號、PIN、訂單號、電話。",
    "date 用 YYYY-MM-DD，而且必須是這些日子之一：" + dates.join(", "),
    "若日期只寫了幾號、或時間是從口語推斷（例如晚上8.15、下午5.52），把 uncertain 設為 true。明確的 24 小時制就不要標記。",
    "time 用 24 小時 HH:MM。沒有寫到、也沒有出現在照片上的時間必須是 null。不要猜、不要補 03:30、20:00、02:30 或其他常見時刻，也不要把別的日子或其他項目的時間抄過來。不要把時間改成整點或半點。照片上看得到的時刻要照抄，而且同一個標題只輸出一筆。",
    "stayName 與 stayAddress 沒有就 null。stayTime 只有入住那一句自己寫了時間才填，否則 null。住宿可以沒有時間。",
    "activities 是景點或活動，transport 是飛機、火車、開車、接駁。",
    text.trim() ? "原文：\n" + text.trim() : hasImages ? "沒有貼文字，請只讀照片。" : "原文：",
  ].filter(Boolean).join("\n");
}

function acceptedDays(raw: unknown, dates: readonly string[]): ImportDayDraft[] {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { days?: unknown }).days)) throw new Error("parse");
  return modelDaysToDrafts(raw as { days?: ModelDay[] | null }, dates);
}

function draftStopKey(stop: ImportStopDraft): string {
  return [stop.category, stop.title.trim(), stop.time ?? "", (stop.address ?? "").trim()].join("|");
}

/** Combine per-photo reads. The same activity seen twice is kept once. */
export function mergeDraftDays(groups: readonly ImportDayDraft[][]): ImportDayDraft[] {
  const byDate = new Map<string, ImportDayDraft>();
  for (const group of groups) {
    for (const day of group) {
      const existing = byDate.get(day.date);
      if (!existing) {
        byDate.set(day.date, { ...day, stops: orderDayStops(day.stops) });
        continue;
      }
      const seen = new Set(existing.stops.map(draftStopKey));
      const stops = [...existing.stops];
      for (const stop of day.stops) {
        const key = draftStopKey(stop);
        if (seen.has(key)) continue;
        seen.add(key);
        stops.push(stop);
      }
      existing.stops = orderDayStops(stops);
      if (!existing.city && day.city) existing.city = day.city;
      existing.needsConfirm = existing.needsConfirm || day.needsConfirm;
      existing.dateUncertain = existing.dateUncertain || day.dateUncertain;
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export async function readItinerarySources(
  text: string,
  dates: readonly string[],
  imageCount: number,
  call: (model: string, prompt: string, imageIndex: number | null) => Promise<unknown>,
): Promise<{ days: ImportDayDraft[]; missed: number[] }> {
  const raw = text.trim();
  if (!raw && imageCount === 0) throw new Error("請先貼上行程或上傳照片");
  const groups: ImportDayDraft[][] = [];
  const missed: number[] = [];
  if (raw) groups.push(await readItineraryText(text, dates, (model, prompt) => call(model, prompt, null)));
  for (let index = 0; index < imageCount; index += 1) {
    const days = await readItineraryText("", dates, (model, prompt) => call(model, prompt, index), {
      hasImages: true,
      imageIndex: index + 1,
      imageCount,
    });
    if (days.length === 0) missed.push(index + 1);
    else groups.push(days);
  }
  return { days: mergeDraftDays(groups), missed };
}

export async function readItineraryText(
  text: string,
  dates: readonly string[],
  call: ItineraryModel,
  options?: { hasImages?: boolean; imageIndex?: number; imageCount?: number },
): Promise<ImportDayDraft[]> {
  const raw = text.trim();
  const hasImages = options?.hasImages === true;
  if (!raw && !hasImages) throw new Error("請先貼上行程或上傳照片");
  if (text.length > IMPORT_MAX_CHARS) throw new Error("文字太長，請少貼一點");
  const image = options?.imageIndex && options.imageCount
    ? { index: options.imageIndex, count: options.imageCount }
    : undefined;
  const prompt = itineraryPrompt(raw, dates, hasImages, image);
  const finish = (days: ImportDayDraft[]) => (hasImages ? days : stripInventedTimes(raw, days, dates));
  const once = async (model: string) => finish(acceptedDays(await call(model, prompt), dates));
  try {
    return await once(ITINERARY_MODELS.primary);
  } catch (error) {
    if (isQuotaError(error)) throw new Error(QUOTA_MESSAGE);
    try {
      return await once(ITINERARY_MODELS.retry);
    } catch (retryError) {
      if (isQuotaError(retryError)) throw new Error(QUOTA_MESSAGE);
      throw new Error(RETRY_MESSAGE);
    }
  }
}

function cleanDraft(stop: ImportStopDraft): Stop | null {
  const title = tidy(stop.title, 60);
  if (!title.text) return null;
  const category = parseStopCategory(stop.category) ?? "景點";
  const note = tidy(stop.note, 80);
  const address = tidy(stop.address, 80);
  const next: Stop = {
    id: "",
    date: "",
    title: title.text,
    time: category === "住宿"
      ? (stop.time && stop.time !== UNSET_TIME ? readClock(stop.time).time : null)
      : stop.time === UNSET_TIME ? UNSET_TIME : readClock(stop.time).time,
    note: note.text || null,
    category,
  };
  if (address.text) next.address = address.text;
  return next;
}

export function buildImportedTrip<T extends { stops: Stop[]; hiddenSeeds?: string[] }>(
  doc: T,
  visible: readonly StopLike[],
  days: readonly ImportDayView[],
  newId: () => string,
): { stops: Stop[]; hiddenSeeds: string[]; wrote: number } | { error: string } {
  let stops = doc.stops.map((stop) => ({ ...stop }));
  const hidden = new Set(doc.hiddenSeeds ?? []);
  let wrote = 0;
  for (const raw of days) {
    if (!uniqueTripDates().includes(raw.date)) continue;
    const before = visible.filter((stop) => stop.date === raw.date).map(asDraft);
    const day = restatus({ ...raw, before });
    if (!willWrite(day)) continue;
    const nextStops = orderDayStops(day.stops.map(cleanDraft).filter((stop): stop is Stop => Boolean(stop)));
    if (duplicateItemCount(nextStops) > 0) return { error: "時間重複" };
    if (nextStops.some((stop) => needsChosenTime(stop))) return { error: "請選時間" };
    if (day.status === "add" && nextStops.length === 0) continue;
    stops = stops.filter((stop) => stop.date !== day.date);
    if (before.length > 0) {
      for (const seed of SEEDED_STAYS) {
        if (seed.date === day.date) hidden.add(seed.id);
      }
    }
    for (const stop of nextStops) {
      stops.push({ ...stop, id: newId(), date: day.date });
    }
    wrote += 1;
    if (stops.length > 200) return { error: "行程太長了" };
  }
  return { stops, hiddenSeeds: [...hidden], wrote };
}

export function snapshotItinerary(doc: { stops: Stop[]; hiddenSeeds?: string[] }): ItinerarySnapshot {
  return {
    stops: doc.stops.map((stop) => ({ ...stop })),
    hiddenSeeds: [...(doc.hiddenSeeds ?? [])],
  };
}

export function restoreItinerary<T extends { stops: Stop[]; hiddenSeeds?: string[] }>(doc: T, snapshot: ItinerarySnapshot): T {
  return {
    ...doc,
    stops: snapshot.stops.map((stop) => ({ ...stop })),
    hiddenSeeds: [...snapshot.hiddenSeeds],
  };
}

export function nextImportHits(hits: readonly number[], now: number): { ok: boolean; hits: number[] } {
  const fresh = hits.filter((stamp) => now - stamp < IMPORT_RATE_WINDOW_MS).slice(-IMPORT_RATE_LIMIT);
  if (fresh.length >= IMPORT_RATE_LIMIT) return { ok: false, hits: fresh };
  return { ok: true, hits: [...fresh, now] };
}

export function visibleStops(doc: { stops: Stop[]; hiddenSeeds?: string[] }): Stop[] {
  return mergeSeededStays(doc.stops.map((stop) => ({ ...stop })), doc.hiddenSeeds);
}

function parseStopDraft(input: unknown): ImportStopDraft | null {
  if (!input || typeof input !== "object") return null;
  const row = input as Record<string, unknown>;
  const title = typeof row.title === "string" ? row.title : "";
  if (!title.trim()) return null;
  return {
    category: typeof row.category === "string" ? row.category : "景點",
    title,
    time: typeof row.time === "string" && row.time.trim() ? row.time : null,
    note: typeof row.note === "string" ? row.note : null,
    address: typeof row.address === "string" ? row.address : null,
    needsConfirm: row.needsConfirm === true,
    fresh: row.fresh === true,
  };
}

export function parseImportSelection(input: unknown): ImportDayView[] {
  if (!Array.isArray(input)) throw new Error("請再整理一次");
  const days: ImportDayView[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const resolved = typeof row.date === "string" ? resolveTripDate(row.date, uniqueTripDates()) : null;
    if (!resolved) continue;
    days.push({
      date: resolved.date,
      city: typeof row.city === "string" ? row.city : null,
      dateUncertain: row.dateUncertain === true || resolved.uncertain,
      needsConfirm: row.needsConfirm === true,
      stops: Array.isArray(row.stops) ? row.stops.map(parseStopDraft).filter((stop): stop is ImportStopDraft => Boolean(stop)) : [],
      before: [],
      status: "add",
      included: row.included !== false,
      choice: row.choice === "replace" || row.choice === "keep" ? row.choice : null,
    });
  }
  return days;
}
