export const EXPENSE_CATEGORIES = ["油錢", "超市", "餐廳", "住宿", "門票", "其他"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const STOP_CATEGORIES = ["景點", "住宿", "吃飯", "交通", "溫泉", "購物"] as const;
export type StopCategory = (typeof STOP_CATEGORIES)[number];

/** Choices in the add-stop sheet. Older labels such as 溫泉 and 購物 still render. */
export const PLAN_CATEGORIES = ["景點", "吃飯", "交通"] as const;

/** A short custom label, or one of the stored categories including legacy ones. */
export function parseStopCategory(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  if ((STOP_CATEGORIES as readonly string[]).includes(text)) return text;
  if (/^[\u4e00-\u9fffA-Za-z0-9]{1,6}$/.test(text)) return text;
  return null;
}

export const TIME_SLOTS = Array.from({ length: 48 }, (_, index) => {
  const hour = String(Math.floor(index / 2)).padStart(2, "0");
  const minute = index % 2 === 0 ? "00" : "30";
  return `${hour}:${minute}`;
});

export function isExpenseCategory(value: string): value is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

export function isStopCategory(value: string): value is StopCategory {
  return (STOP_CATEGORIES as readonly string[]).includes(value);
}

export type FlightStop = { when: string; code: string; place: string };

export type FlightPill = { tone: "info" | "warn"; text: string };

export type FlightLeg = {
  from: string;
  to: string;
  route: string;
  meta: string | null;
  warn: string | null;
  depart: FlightStop;
  arrive: FlightStop;
  carrier: string | null;
  pills: FlightPill[];
  /** Shown on the route line when this is a connection, not a nonstop. */
  via?: string;
};

export const FLIGHT_GROUPS: { title: string; legs: FlightLeg[] }[] = [
  {
    title: "去程 12/20–12/21 · 臺灣 → 芬蘭",
    legs: [
      {
        from: "12/20 23:00",
        to: "12/21 04:45",
        route: "TPE 桃園 T2 → DXB 杜拜 T3",
        meta: "阿聯酋 EK367 · 轉機 3h45m · 行李直掛",
        warn: null,
        depart: { when: "12/20 23:00", code: "TPE", place: "桃園 T2" },
        arrive: { when: "12/21 04:45", code: "DXB", place: "杜拜 T3" },
        carrier: "阿聯酋 EK367",
        pills: [
          { tone: "info", text: "轉機 3h45m" },
          { tone: "info", text: "行李直掛" },
        ],
      },
      {
        from: "12/21 08:30",
        to: "12/21 12:30",
        route: "DXB 杜拜 T3 → CPH 哥本哈根 T3",
        meta: "阿聯酋 EK151",
        warn: "轉機 4h30m · 可能須領取並重新托運行李",
        depart: { when: "12/21 08:30", code: "DXB", place: "杜拜 T3" },
        arrive: { when: "12/21 12:30", code: "CPH", place: "哥本哈根 T3" },
        carrier: "阿聯酋 EK151",
        pills: [
          { tone: "info", text: "轉機 4h30m" },
          { tone: "warn", text: "可能須領取並重新托運行李" },
        ],
      },
      {
        from: "12/21 17:00",
        to: "12/21 20:15",
        route: "CPH 哥本哈根 T3 → RVN 羅瓦涅米",
        meta: "北歐航空 SK1976",
        warn: null,
        depart: { when: "12/21 17:00", code: "CPH", place: "哥本哈根 T3" },
        arrive: { when: "12/21 20:15", code: "RVN", place: "羅瓦涅米" },
        carrier: "北歐航空 SK1976",
        pills: [],
      },
    ],
  },
  {
    title: "中段 12/26 · 芬蘭 → 冰島",
    legs: [
      {
        from: "12/26 15:20",
        to: "12/26 17:15",
        route: "HEL 赫爾辛基 → KEF 凱夫拉維克",
        meta: "芬蘭航空 AY993 · 直飛 · A321",
        warn: null,
        depart: { when: "12/26 15:20", code: "HEL", place: "赫爾辛基" },
        arrive: { when: "12/26 17:15", code: "KEF", place: "凱夫拉維克" },
        carrier: "芬蘭航空 AY993",
        pills: [
          { tone: "info", text: "直飛" },
          { tone: "info", text: "A321" },
        ],
      },
    ],
  },
  {
    title: "回程 2027/01/04–01/05 · 冰島 → 臺灣",
    legs: [
      {
        from: "1/4 07:40",
        to: "1/4 10:55",
        route: "KEF 凱夫拉維克 → LGW 倫敦蓋特威克北航廈",
        meta: "冰島航空 FI470 · 阿聯酋聯程開票",
        warn: "阿聯酋聯程開票（EK3384／EK016／EK366），蓋特威克北航廈同航廈轉機 2 小時 45 分；報到時確認行李是否直掛桃園，若需重掛時間偏緊，建議備妥 UK ETA",
        depart: { when: "1/4 07:40", code: "KEF", place: "凱夫拉維克" },
        arrive: { when: "1/4 10:55", code: "LGW", place: "倫敦蓋特威克北航廈" },
        carrier: "冰島航空 FI470",
        pills: [],
      },
      {
        from: "1/4 13:40",
        to: "1/5 00:40",
        route: "LGW 倫敦蓋特威克北航廈 → DXB 杜拜 T3",
        meta: "阿聯酋 EK016 · A380 · 飛行 7 小時 · 杜拜轉機 3 小時",
        warn: null,
        depart: { when: "1/4 13:40", code: "LGW", place: "倫敦蓋特威克北航廈" },
        arrive: { when: "1/5 00:40", code: "DXB", place: "杜拜 T3" },
        carrier: "阿聯酋 EK016",
        pills: [
          { tone: "info", text: "A380" },
          { tone: "info", text: "杜拜轉機 3 小時" },
        ],
      },
      {
        from: "1/5 03:40",
        to: "1/5 15:35",
        route: "DXB 杜拜 T3 → TPE 桃園 T2",
        meta: "阿聯酋 EK366 · A380",
        warn: null,
        depart: { when: "1/5 03:40", code: "DXB", place: "杜拜 T3" },
        arrive: { when: "1/5 15:35", code: "TPE", place: "桃園 T2" },
        carrier: "阿聯酋 EK366",
        pills: [{ tone: "info", text: "A380" }],
      },
    ],
  },
];

export const CITIES = [
  { id: "rvn", name: "羅瓦涅米", latitude: 66.5039, longitude: 25.7294 },
  { id: "hel", name: "赫爾辛基", latitude: 60.1699, longitude: 24.9384 },
  { id: "kef", name: "雷克雅維克", latitude: 64.1466, longitude: -21.9426 },
] as const;

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export function eachDate(start: string, end: string): string[] {
  const dates: string[] = [];
  let cursor = start;
  while (cursor <= end) {
    dates.push(cursor);
    const [year, month, day] = cursor.split("-").map(Number);
    cursor = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
  }
  return dates;
}

export function formatDay(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${month}/${day} 週${weekday}`;
}

export const ITINERARY: { id: string; title: string; hint: string; dates: string[] }[] = [
  { id: "depart", title: "出發", hint: "12/20", dates: ["2026-12-20"] },
  { id: "finland", title: "芬蘭段", hint: "12/21–12/26", dates: eachDate("2026-12-21", "2026-12-26") },
  { id: "iceland", title: "冰島段", hint: "12/26–01/04", dates: eachDate("2026-12-26", "2027-01-04") },
  { id: "return", title: "回程", hint: "01/05", dates: ["2027-01-05"] },
];

export const TRIP_DATE_SET = new Set(ITINERARY.flatMap((section) => section.dates));
export const TRIP_NAME = "北歐冰島之旅";

function slashDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${year}/${month}/${day}`;
}

/** First and last day on the itinerary, without a leading zero. */
export function tripDateSpan(): string {
  const dates = uniqueTripDates();
  const first = dates[0] ?? "2026-12-20";
  const last = dates[dates.length - 1] ?? first;
  return `${slashDate(first)} – ${slashDate(last)}`;
}
export const HINGE_DATE = "2026-12-26";

/** 12/26 sits in both the Finland and Iceland lists. The switcher shows it once. */
export function uniqueTripDates(): string[] {
  const seen = new Set<string>();
  const dates: string[] = [];
  for (const section of ITINERARY) {
    for (const date of section.dates) {
      if (seen.has(date)) continue;
      seen.add(date);
      dates.push(date);
    }
  }
  return dates;
}

export function daySectionTitle(date: string): string {
  if (date === HINGE_DATE) return "轉場";
  return ITINERARY.find((section) => section.dates.includes(date))?.title ?? "";
}

/**
 * Nights spent on the ground.
 * 12/20 is the red-eye out of Taipei, 1/4 is the red-eye home, and 1/5 is arrival day.
 * 12/26 still sleeps in Iceland after the afternoon hop.
 */
export function sleepsOvernight(date: string): boolean {
  return date >= "2026-12-21" && date <= "2027-01-03";
}

/** One night at Hekla, shown until someone edits or deletes it. No booking code. */
export const SEEDED_STAYS = [
  {
    id: "stay-hekla-2027-01-02",
    date: "2027-01-02",
    title: "ÖÖD 赫克拉地平線（ÖÖD Hekla Horizon - Mirror Houses）",
    time: null,
    note: "Rangarthing ytra｜標準小屋（苔蘚主題）1 間＋冰川家庭小屋 1 間",
    category: "住宿" as const,
    maps: "ÖÖD Hekla Horizon - Mirror Houses, Iceland",
  },
];

export function stayMapsQuery(id: string, title: string): string {
  return SEEDED_STAYS.find((stay) => stay.id === id)?.maps ?? title;
}

/** Keep a deleted seed hidden, and leave a saved copy in place of the default. */
export function mergeSeededStays<T extends { id: string }>(stops: T[], hidden: readonly string[] | undefined): T[] {
  const hiddenIds = new Set(hidden ?? []);
  const next = [...stops];
  for (const stay of SEEDED_STAYS) {
    if (hiddenIds.has(stay.id) || next.some((stop) => stop.id === stay.id)) continue;
    next.push(stay as unknown as T);
  }
  return next;
}
