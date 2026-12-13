export const EXPENSE_CATEGORIES = ["油錢", "超市", "餐廳", "住宿", "門票", "其他"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const STOP_CATEGORIES = ["景點", "住宿", "吃飯", "交通", "溫泉", "購物"] as const;
export type StopCategory = (typeof STOP_CATEGORIES)[number];

export function isExpenseCategory(value: string): value is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

export function isStopCategory(value: string): value is StopCategory {
  return (STOP_CATEGORIES as readonly string[]).includes(value);
}

export type FlightLeg = {
  from: string;
  to: string;
  route: string;
  meta: string | null;
  warn: string | null;
};

export const FLIGHT_GROUPS: { title: string; legs: FlightLeg[] }[] = [
  {
    title: "去程 12/20–12/21",
    legs: [
      {
        from: "12/20 23:00",
        to: "12/21 04:45",
        route: "TPE 桃園 T2 → DXB 杜拜 T3",
        meta: "阿聯酋 EK367 · 轉機 3h45m · 行李直掛",
        warn: null,
      },
      {
        from: "12/21 08:30",
        to: "12/21 12:30",
        route: "DXB 杜拜 T3 → CPH 哥本哈根 T3",
        meta: "阿聯酋 EK151",
        warn: "轉機 4h30m · 可能須領取並重新托運行李",
      },
      {
        from: "12/21 17:00",
        to: "12/21 20:15",
        route: "CPH 哥本哈根 T3 → RVN 羅瓦涅米",
        meta: "北歐航空 SK1976",
        warn: null,
      },
    ],
  },
  {
    title: "中段 12/26",
    legs: [
      {
        from: "12/26 15:20",
        to: "12/26 17:15",
        route: "HEL 赫爾辛基 → KEF 雷克雅維克",
        meta: null,
        warn: null,
      },
    ],
  },
  {
    title: "回程 2027/01/04",
    legs: [
      {
        from: "01/04 07:40",
        to: "01/05 15:35 (+1)",
        route: "KEF 雷克雅維克 → TPE 台北 T2",
        meta: null,
        warn: "於倫敦轉機 · 領取並重新托運行李",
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
export const HINGE_DATE = "2026-12-26";
