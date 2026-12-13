import { uniqueTripDates } from "./trip-data";

const DEPARTURE_AT = Date.parse("2026-12-20T15:00:00.000Z");
/** RVN arrival 2026-12-21 20:15 Europe/Helsinki (EET, UTC+2). */
export const OUTBOUND_ARRIVAL_AT = Date.parse("2026-12-21T18:15:00.000Z");
/** KEF departure 2027-01-04 07:40 Atlantic/Reykjavik (UTC year-round). */
export const RETURN_DEPARTURE_AT = Date.parse("2027-01-04T07:40:00.000Z");
export const RETURN_OPEN_AT = RETURN_DEPARTURE_AT - 12 * 60 * 60 * 1000;
/** TPE arrival 2027-01-05 15:35 Asia/Taipei. */
export const RETURN_ARRIVAL_AT = Date.parse("2027-01-05T07:35:00.000Z");

export type FlightDeckMode = "outbound" | "collapsed" | "return" | "done";
export type FlightTab = "out" | "back";

/** Expanded on the way out, tucked away mid-trip, open again from 12 hours before the flight home. */
export function flightDeck(now: number): { mode: FlightDeckMode; tab: FlightTab } {
  if (now < OUTBOUND_ARRIVAL_AT) return { mode: "outbound", tab: "out" };
  if (now < RETURN_OPEN_AT) return { mode: "collapsed", tab: "out" };
  if (now < RETURN_ARRIVAL_AT) return { mode: "return", tab: "back" };
  return { mode: "done", tab: "back" };
}

/** Legs stay closed until the return window. The countdown is separate and stays up before departure. */
export function flightDetailsOpen(mode: FlightDeckMode): boolean {
  return mode === "return";
}

export function flightCountdown(now: number): { label: string; target: number } | null {
  const deck = flightDeck(now);
  if (deck.mode === "outbound") {
    if (now < DEPARTURE_AT) return { label: "距離桃園起飛", target: DEPARTURE_AT };
    return { label: "距離抵達羅瓦涅米", target: OUTBOUND_ARRIVAL_AT };
  }
  if (deck.mode === "return") {
    if (now < RETURN_DEPARTURE_AT) return { label: "距離雷克雅維克起飛", target: RETURN_DEPARTURE_AT };
    return { label: "距離抵達桃園", target: RETURN_ARRIVAL_AT };
  }
  return null;
}
const FIRST_DAY = "2026-12-20";
const LAST_DAY = "2027-01-05";

export const FINALE_DAY = "2027-01-04";

export type TripPhase =
  | { kind: "countdown"; days: number; hours: number; minutes: number; seconds: number }
  | { kind: "traveling"; day: number }
  | { kind: "done" };

export function taipeiDate(ms: number): string {
  return new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function dayNumber(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

/** Day 1 before departure, the Taipei calendar day during the trip, the last day after. */
export function initialTripDate(now: number): string {
  const today = taipeiDate(now);
  const dates = uniqueTripDates();
  const first = dates[0] ?? FIRST_DAY;
  if (dates.includes(today)) return today;
  if (today < first) return first;
  return dates[dates.length - 1] ?? first;
}

/** Countdown until 2026-12-20 23:00 Taipei, then the trip day, then the closing line. */
export function tripPhase(now: number): TripPhase {
  if (now < DEPARTURE_AT) {
    const seconds = Math.floor((DEPARTURE_AT - now) / 1000);
    return {
      kind: "countdown",
      days: Math.floor(seconds / 86_400),
      hours: Math.floor((seconds % 86_400) / 3600),
      minutes: Math.floor((seconds % 3600) / 60),
      seconds: seconds % 60,
    };
  }
  const today = taipeiDate(now);
  if (today > LAST_DAY) return { kind: "done" };
  return { kind: "traveling", day: dayNumber(today) - dayNumber(FIRST_DAY) + 1 };
}

/** Letters and the recap open on 1/4 Taipei time, or earlier when the host unlocks them. */
export function surpriseOpen(unlocked: boolean, now: number): boolean {
  return unlocked || taipeiDate(now) >= FINALE_DAY;
}

/** 留言 and 結案 stay hidden until the finale. Preview keeps both visible for QA. */
export function surpriseTabsVisible(preview: boolean, finale: boolean): boolean {
  return preview || finale;
}

export type PlaceId = "rovaniemi" | "reykjavik" | "thingvellir" | "vik" | "jokulsarlon" | "taipei";

export type DayPlace = {
  id: PlaceId;
  name: string;
  latitude: number;
  longitude: number;
  aurora: boolean;
};

export const DAY_PLACES: Record<Exclude<PlaceId, never>, DayPlace> = {
  taipei: { id: "taipei", name: "台北", latitude: 25.0773, longitude: 121.2325, aurora: false },
  rovaniemi: { id: "rovaniemi", name: "羅瓦涅米", latitude: 66.5039, longitude: 25.7294, aurora: true },
  reykjavik: { id: "reykjavik", name: "雷克雅維克", latitude: 64.1466, longitude: -21.9426, aurora: true },
  thingvellir: { id: "thingvellir", name: "黃金圈", latitude: 64.2559, longitude: -21.129, aurora: true },
  vik: { id: "vik", name: "維克", latitude: 63.4186, longitude: -19.006, aurora: true },
  jokulsarlon: { id: "jokulsarlon", name: "冰河湖", latitude: 64.0784, longitude: -16.2306, aurora: true },
};

function scheduledPlace(date: string): DayPlace {
  if (date <= "2026-12-20" || date >= "2027-01-05") return DAY_PLACES.taipei;
  if (date <= "2026-12-25") return DAY_PLACES.rovaniemi;
  if (date <= "2026-12-28") return DAY_PLACES.reykjavik;
  if (date === "2026-12-29") return DAY_PLACES.thingvellir;
  if (date <= "2026-12-31") return DAY_PLACES.vik;
  if (date <= "2027-01-02") return DAY_PLACES.jokulsarlon;
  return DAY_PLACES.reykjavik;
}

/** Where the group is on that calendar day. A stop note can move an Iceland day. */
export function placeOnDate(date: string, hints: { date: string; text: string }[] = []): DayPlace {
  const scheduled = scheduledPlace(date);
  if (date < "2026-12-26" || date > "2027-01-04") return scheduled;
  const hinted = hints.filter((item) => item.date === date).map((item) => item.text).join(" ");
  const guessed = guessPlace(hinted);
  if (!guessed || guessed === "taipei") return scheduled;
  return DAY_PLACES[guessed];
}

export function placeById(id: string | null | undefined): DayPlace | null {
  if (!id || !(id in DAY_PLACES)) return null;
  return DAY_PLACES[id as PlaceId];
}

export type TripFocus = {
  kind: "pretrip" | "enroute" | "finland" | "transfer" | "iceland" | "return" | "home";
  placeId: PlaceId;
  auroraLabel: string;
  highlightDate: string | null;
  flight: "summary" | "quiet" | "mid" | "return" | "none";
};

const PLACE_LABEL: Record<PlaceId, string> = {
  taipei: "台北",
  rovaniemi: "羅瓦涅米",
  reykjavik: "雷克雅維克",
  thingvellir: "黃金圈",
  vik: "南岸維克",
  jokulsarlon: "冰河湖",
};

const ICELAND_DAY: Record<string, PlaceId> = {
  "2026-12-27": "reykjavik",
  "2026-12-28": "reykjavik",
  "2026-12-29": "thingvellir",
  "2026-12-30": "vik",
  "2026-12-31": "vik",
  "2027-01-01": "jokulsarlon",
  "2027-01-02": "jokulsarlon",
  "2027-01-03": "reykjavik",
};

export function guessPlace(text: string): PlaceId | null {
  const value = text.toLowerCase();
  if (/冰河湖|jökulsárlón|jokulsarlon/.test(value)) return "jokulsarlon";
  if (/黃金圈|þingvellir|thingvellir/.test(value)) return "thingvellir";
  if (/vík|\bvik\b|維克|南岸/.test(value)) return "vik";
  if (/雷克雅維克|reykjavik|\bkef\b/.test(value)) return "reykjavik";
  if (/羅瓦涅米|rovaniemi/.test(value)) return "rovaniemi";
  return null;
}

function focus(kind: TripFocus["kind"], placeId: PlaceId, auroraLabel: string, highlightDate: string | null, flight: TripFocus["flight"]): TripFocus {
  return { kind, placeId, auroraLabel, highlightDate, flight };
}

/** What the trip tab should lead with, in Taipei time. */
export function tripFocus(now: number, hints: { date: string; text: string }[] = []): TripFocus {
  const today = taipeiDate(now);
  if (now < DEPARTURE_AT) {
    return focus("pretrip", "rovaniemi", "首站 羅瓦涅米 · 今晚極光", null, "summary");
  }
  if (today <= "2026-12-20") {
    return focus("enroute", "rovaniemi", "首站 羅瓦涅米 · 今晚極光", today, "summary");
  }
  if (today <= "2026-12-25") {
    return focus("finland", "rovaniemi", "羅瓦涅米 · 今晚極光", today, "quiet");
  }
  if (today === "2026-12-26") {
    return focus("transfer", "reykjavik", "雷克雅維克 · 今晚極光", today, "mid");
  }
  if (today <= "2027-01-03") {
    const hinted = hints.filter((item) => item.date === today).map((item) => item.text).join(" ");
    const placeId = guessPlace(hinted) ?? ICELAND_DAY[today] ?? "reykjavik";
    return focus("iceland", placeId, `${PLACE_LABEL[placeId]} · 今晚極光`, today, "quiet");
  }
  if (today === "2027-01-04") {
    return focus("return", "reykjavik", "雷克雅維克 · 今晚極光", today, "return");
  }
  return focus("home", "reykjavik", "", null, "none");
}
